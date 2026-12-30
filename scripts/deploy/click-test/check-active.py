if __name__ == "__main__":
    try:
        require(pwd.getpwuid(os.getuid()).pw_name == "deploy" and platform.machine() == "x86_64", "Zuordnung")
        with (PRIVATE / "edge.lock").open("rb") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            edge = fixed_files()
            require(inspect(edge, "State.Running") is True, "Gateway inaktiv")
            print("CHECK original IDs, config and rollback lock intact", flush=True)
            source = deployed(read_env())
            require(source.sha == INITIAL_SHA, "Teststand abweichend")
            check_config(source.image)
            ids = services(source)
            print("CHECK private database and cache isolated, live containers verified", flush=True)
            public(source)
            print("CHECK live profile and both replicas ready", flush=True)
            idle(ids)
            print("CHECK no active classes or live connections", flush=True)
    except RuntimeError as err:
        sys.exit(f"STOP: {err}")
    except Exception as err:
        sys.exit(f"STOP: {type(err).__name__}")
