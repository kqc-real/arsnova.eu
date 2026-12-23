import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { ProductVideoPageComponent } from './product-video-page.component';

it('springt am Ende des Produktfilms ohne erneuten Start zum Anfang', () => {
  const fixture = TestBed.createComponent(ProductVideoPageComponent);
  fixture.detectChanges();
  const video: HTMLVideoElement = fixture.nativeElement.querySelector('video');
  const play = vi.spyOn(video, 'play').mockResolvedValue();
  video.currentTime = 366;
  video.dispatchEvent(new Event('ended'));
  expect(video.currentTime).toBe(0);
  expect(play).not.toHaveBeenCalled();
});
