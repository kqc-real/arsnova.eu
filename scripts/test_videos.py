import json
import os
import shlex
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import prune_videos
import videos


class VideoKeyTest(unittest.TestCase):
    def test_only_restricted_key_is_added_once(self):
        import base64
        from install_video_key import install

        key = base64.b64encode(
            b'\x00\x00\x00\x0bssh-ed25519\x00\x00\x00\x20' + os.urandom(32)
        ).decode()
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            auth = directory / 'authorized_keys'
            auth.write_bytes(b'# existing')
            for invalid in [key + '\nssh-rsa invalid', 'AAAA', key.lower()]:
                with self.assertRaises(ValueError):
                    install(directory, invalid)
            self.assertEqual(auth.read_bytes(), b'# existing')
            install(directory, key)
            install(directory, key)
            self.assertEqual(
                auth.read_text(),
                '# existing\nrestrict,command="/usr/bin/python3 -I /home/deploy/arsnova.eu/scripts/video_archive.py /home/deploy/arsnova-videos" ssh-ed25519 '
                + key
                + ' arsnova-click-video\n',
            )
            auth.write_text('ssh-ed25519 ' + key + '\n')
            with self.assertRaises(ValueError):
                install(directory, key)


class VideoSyncTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Path(tmp.name) / 'store'
        self.source = Path(tmp.name) / 'source'
        self.name = 'teaching/clip-de-v1.mp4'
        self.movie = self.source / self.name
        self.movie.parent.mkdir(parents=True)
        self.movie.write_bytes(b'original')
        self.manifest = {self.name: videos.digest(b'original')}

    def test_preserves_previous_versions_and_does_not_need_source_again(self):
        videos.sync(self.store, self.source, self.manifest)
        old = self.store / self.name
        self.movie.unlink()
        videos.sync(self.store, None, self.manifest)
        self.assertEqual(old.read_bytes(), b'original')
        videos.sync(self.store, self.source, {})
        self.assertEqual(old.read_bytes(), b'original')

    def test_rejects_wrong_checksum_without_overwriting(self):
        self.movie.write_bytes(b'other')
        with self.assertRaises(ValueError):
            videos.sync(self.store, self.source, self.manifest)
        self.assertFalse((self.store / self.name).exists())
        with self.assertRaises(ValueError):
            videos.sync(self.source, None, self.manifest)
        self.assertEqual(self.movie.read_bytes(), b'other')

    def test_changed_movie_needs_a_new_version(self):
        manifest = self.source / 'videos.json'
        manifest.write_text('{}')
        with (
            patch.object(videos, 'ASSETS', self.source),
            patch.object(videos, 'MANIFEST', manifest),
        ):
            self.movie.write_bytes(b'0000ftyporiginal')
            videos.update_manifest([self.name])
            before = manifest.read_bytes()
            self.movie.write_bytes(b'0000ftyprevised')
            with self.assertRaises(ValueError):
                videos.update_manifest([self.name])
            self.assertEqual(manifest.read_bytes(), before)

    def test_rejects_symlink(self):
        self.store.mkdir()
        (self.store / 'teaching').symlink_to(self.movie.parent)
        with self.assertRaises(ValueError):
            videos.sync(self.store, self.source, self.manifest)

    def test_publish_two_hosts_then_retry_without_upload(self):
        sent = []
        transfer = videos.transfer

        def local_ssh(command, manifest):
            self.assertEqual(command[0], 'ssh')
            host = command[-2]
            remote = shlex.split(command[-1])
            self.assertEqual(remote[-1], '/home/deploy/arsnova-videos')
            remote[-1] = str(self.store / host)
            count = transfer(remote, manifest)
            sent.append((host, count))
            return count

        with (
            patch.object(videos, 'STORE', self.source),
            patch.object(videos, 'transfer', local_ssh),
        ):
            videos.publish(['first', 'second'], self.manifest)
            videos.publish(['first', 'second'], self.manifest)
        self.assertEqual(sent, [('first', 1), ('second', 1), ('first', 0), ('second', 0)])
        for host in ['first', 'second']:
            self.assertEqual((self.store / host / self.name).read_bytes(), self.movie.read_bytes())

    def test_incomplete_or_corrupt_upload_never_becomes_public(self):
        receiver = Path(videos.__file__).with_name('video_archive.py')
        for payload in [b'8\nshort', b'8\nwrong123']:
            result = subprocess.run(
                [sys.executable, '-I', str(receiver), str(self.store)],
                input=json.dumps(self.manifest).encode() + b'\n' + payload,
                capture_output=True,
                check=False,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout.strip(), self.name.encode())
            self.assertFalse((self.store / self.name).exists())

    def test_rejects_unexpected_requests_and_missing_confirmation(self):
        for message in ['../private.txt', '']:
            with self.assertRaises(ValueError):
                videos.transfer(
                    [sys.executable, '-c', f'print({message!r})' if message else 'pass'],
                    self.manifest,
                )

    @patch('videos.subprocess.run')
    def test_target_configuration_is_required_and_cannot_pass_ssh_flags(self, run):
        run.return_value.returncode = 0
        for invalid in ['', '-x', 'alias;other']:
            run.return_value.stdout = invalid
            with self.assertRaises(ValueError):
                videos.publish_targets()

    def test_dry_run_does_not_change_the_manifest_or_upload(self):
        manifest = self.source / 'videos.json'
        manifest.write_text('{}')
        self.movie.write_bytes(b'0000ftyporiginal')
        with (
            patch.object(videos, 'ASSETS', self.source),
            patch.object(videos, 'MANIFEST', manifest),
        ):
            with (
                patch.object(videos, 'publish_targets', return_value=['first']),
                patch.object(videos, 'publish') as publish,
            ):
                with (
                    patch.object(videos, 'inventory', return_value=[self.name]),
                    patch.object(sys, 'argv', ['videos.py', '--publish', '--dry-run']),
                ):
                    videos.main()
                publish.assert_not_called()
        self.assertEqual(manifest.read_text(), '{}')

    @patch('videos.subprocess.run')
    def test_local_sync_fetches_missing_snapshot_once_without_archive(self, run):
        name = 'teaching/test-local-v1.mp4'
        run.side_effect = [
            Mock(returncode=1),
            Mock(returncode=0),
            Mock(returncode=0, stdout=b'original'),
        ]
        with patch.object(videos, 'STORE', self.store), patch.object(videos, 'ASSETS', self.source):
            for _ in range(2):
                videos.sync(self.source, None, {name: videos.digest(b'original')})
        self.assertEqual(run.call_count, 3)
        self.assertEqual(
            run.call_args_list[1].args[0],
            ['git', 'fetch', '--no-tags', '--no-write-fetch-head', 'origin', videos.SNAPSHOT],
        )
        self.assertEqual((self.source / name).read_bytes(), b'original')

    def test_server_protects_active_files_and_refreshes_only_tracked_sidecars(self):
        root = self.source.parent
        state = root / '.deploy-state/video-retirement.json'
        state.parent.mkdir()
        state.write_text(json.dumps({self.name: 100, 'other': 200}))
        manifest = root / 'videos.json'
        manifest.write_text(json.dumps(self.manifest))
        self.movie.with_suffix('.vtt').write_bytes(b'old')
        self.movie.with_suffix('.webp').write_bytes(b'poster')
        with (
            patch.object(videos, 'ROOT', root),
            patch.object(videos, 'STORE', self.store),
            patch.object(videos, 'ASSETS', self.source),
            patch.object(videos, 'MANIFEST', manifest),
            patch('videos.import_predecessors'),
            patch.object(sys, 'argv', ['videos.py', '--server', '--source', str(self.source)]),
        ):
            videos.main()
            self.assertEqual(json.loads(state.read_text()), {'other': 200})
            self.movie.with_suffix('.vtt').write_bytes(b'corrected')
            videos.main()
            archived = self.store / self.name
            self.assertEqual(archived.with_suffix('.vtt').read_bytes(), b'corrected')
            self.assertEqual(archived.with_suffix('.webp').read_bytes(), b'poster')
            self.assertEqual(archived.read_bytes(), b'original')

    def test_import_only_marks_success_and_does_not_restore_pruned_files(self):
        manifest = self.source / 'legacy.json'
        manifest.write_text(json.dumps(self.manifest))
        with (
            patch.object(videos, 'STORE', self.store),
            patch.object(videos, 'LEGACY_MANIFEST', manifest),
            patch('videos.snapshot_reader') as reader,
        ):
            reader.return_value.side_effect = [b'wrong', b'original']
            with self.assertRaises(ValueError):
                videos.import_predecessors()
            videos.import_predecessors()
            (self.store / self.name).unlink()
            videos.import_predecessors()
            self.assertFalse((self.store / self.name).exists())

    @patch('videos.subprocess.run')
    def test_server_fetches_pinned_snapshot_only_for_missing_media(self, run):
        run.side_effect = [
            Mock(returncode=1),
            Mock(returncode=0),
            Mock(returncode=0, stdout=b'original'),
        ]
        with patch.object(videos, 'STORE', self.store):
            videos.sync(self.store, None, self.manifest)
            videos.sync(self.store, None, self.manifest)
        self.assertEqual(run.call_count, 3)
        self.assertEqual(
            run.call_args_list[1].args[0],
            ['git', 'fetch', '--no-tags', '--no-write-fetch-head', 'origin', videos.SNAPSHOT],
        )
        self.assertEqual((self.store / self.name).read_bytes(), self.movie.read_bytes())

    @patch('videos.subprocess.run')
    def test_server_stops_if_snapshot_fetch_fails(self, run):
        run.return_value.returncode = 1
        with patch.object(videos, 'STORE', self.store), self.assertRaises(ValueError):
            videos.sync(self.store, None, self.manifest)
        self.assertFalse((self.store / self.name).exists())

    @patch('videos.subprocess.run')
    def test_snapshot_is_a_fallback_only_for_matching_files(self, run):
        run.return_value.returncode = 1
        with self.assertRaises(ValueError):
            videos.sync(self.store, None, self.manifest)
        run.return_value.returncode = 0
        run.return_value.stdout = b'original'
        videos.sync(self.store, None, self.manifest)
        self.assertEqual((self.store / self.name).read_bytes(), b'original')


class VideoRetentionTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = Path(tmp.name) / 'server'
        self.state = Path(tmp.name) / 'retired.json'
        self.start = 1800000000
        self.end = self.start + 30 * 86400
        self.active = self.add('de-v12')
        self.previous = self.add('de-v10')
        self.rollback = self.add('de-v3')
        self.old = self.add('de-v9')

    def add(self, version):
        file = self.store / 'teaching' / f'clip-{version}.mp4'
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b'video')
        os.utime(file, (1, 1))
        return file

    def prune(self, now):
        def manifest(file):
            return {file.relative_to(self.store).as_posix(): videos.digest(b'video')}

        prune_videos.prune(
            self.store, self.state, manifest(self.active), manifest(self.rollback), now
        )

    def test_numeric_predecessor_rollback_and_unreleased_files_are_protected(self):
        future = self.add('de-v13')
        other = self.add('en-v1')
        link = self.store / 'teaching/clip-de-v11.mp4'
        link.symlink_to(other)
        self.prune(self.start)
        self.prune(self.end - 1)
        self.assertTrue(self.old.exists())
        self.prune(self.end)
        self.assertFalse(self.old.exists())
        self.prune(self.end + 1)
        for file in [self.active, self.previous, self.rollback, future, other, link]:
            self.assertTrue(file.exists())

    def test_manual_rollback_without_prune_restarts_grace_on_next_switch(self):
        day = 86400
        v1 = self.add('it-v1')
        v2 = self.add('it-v2')
        self.active, self.rollback = v2, v1
        self.prune(self.start)
        sidecars = [v1.with_suffix(ext) for ext in ('.vtt', '.webp')]
        for file in sidecars:
            file.write_bytes(b'old')
        # Day 28: manual rollback to v1 does not run cleanup.
        self.active = self.add('it-v3')
        self.prune(self.start + 29 * day)
        self.rollback = self.active
        for elapsed in (31 * day, 59 * day - 1):
            self.prune(self.start + elapsed)
            self.assertTrue(all(f.exists() for f in [v1, *sidecars]))
        self.prune(self.start + 59 * day)
        self.assertTrue(all(not f.exists() for f in [v1, *sidecars]))
        self.assertTrue(v2.exists())

    def test_rollback_then_busy_archive_cannot_reuse_old_deadline(self):
        day = 86400
        v1 = self.add('it-v1')
        v2 = self.add('it-v2')
        self.active, self.rollback = v2, v1
        self.prune(self.start)
        key = v1.relative_to(self.store).as_posix()
        self.assertIn(key, json.loads(self.state.read_text()))
        with prune_videos.archive_lock(self.store):
            # Day 28: rollback executes --server, but never prunes.
            videos.protect_reactivated(self.state, {key: videos.digest(b'video')})
            self.assertNotIn(key, json.loads(self.state.read_text()))
            self.active = self.add('it-v3')
            with self.assertRaises(BlockingIOError):
                with prune_videos.archive_lock(self.store):
                    self.prune(self.start + 29 * day)
        self.rollback = self.active
        for elapsed in (31 * day, 59 * day, 61 * day - 1):
            self.prune(self.start + elapsed)
            self.assertTrue(v1.exists())
        self.prune(self.start + 61 * day)
        self.assertFalse(v1.exists())

    def test_reactivation_restarts_grace_period(self):
        self.prune(self.start)
        original = self.active
        self.active = self.old
        self.prune(self.end - 1)
        self.active = original
        self.prune(self.end)
        self.assertTrue(self.old.exists())

    def test_fresh_upload_cannot_inherit_expired_deadline(self):
        self.prune(self.start)
        os.utime(self.old, (self.end, self.end))
        self.prune(self.end)
        self.assertTrue(self.old.exists())

    def test_missing_rollback_or_invalid_timer_prevents_deletion(self):
        self.prune(self.start)
        self.rollback.unlink()
        with self.assertRaises(ValueError):
            self.prune(self.end)
        self.add('de-v3')
        self.state.write_text('broken')
        with self.assertRaises(ValueError):
            self.prune(self.end)
        self.assertTrue(self.old.exists())

    @patch('prune_videos.subprocess.check_output')
    def test_missing_or_invalid_release_manifest_blocks_cleanup(self, show):
        show.return_value = b'{}'
        with self.assertRaises(ValueError):
            prune_videos.release_manifest('a' * 40)
        show.side_effect = subprocess.CalledProcessError(128, 'git')
        with self.assertRaises(subprocess.CalledProcessError):
            prune_videos.release_manifest('b' * 40)

    def test_concurrent_upload_excludes_archive_cleanup(self):
        with prune_videos.archive_lock(self.store):
            with self.assertRaises(BlockingIOError):
                with prune_videos.archive_lock(self.store):
                    self.fail('Archive lock acquired twice')

    def test_local_checkout_cannot_run_release_cleanup(self):
        with (
            patch.object(prune_videos, 'ROOT', self.store),
            patch.object(prune_videos, 'prune') as cleanup,
        ):
            with self.assertRaises(ValueError):
                prune_videos.main()
            cleanup.assert_not_called()


if __name__ == '__main__':
    unittest.main()
