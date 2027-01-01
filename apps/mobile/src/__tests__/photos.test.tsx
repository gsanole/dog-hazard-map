import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { InMemoryPhotoQueue, InMemoryPinRepository, fakeCamera, fakeLocationService, fix } from '../test-utils/fakes';
import { pickGlass, pickSniffedHard } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

async function renderReady(services: Parameters<typeof renderScreen>[1] = {}) {
  const location = fakeLocationService({ current: fix(43, -88) });
  const result = await renderScreen(<HomeScreen />, { location, ...services });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return result;
}

describe('Adding a photo to a pin', () => {
  it('offers a photo right after a pin is saved', async () => {
    await renderReady();

    await pickGlass();

    expect(await screen.findByRole('button', { name: 'Take photo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose photo' })).toBeTruthy();
  });

  it('takes a photo and queues it to upload for that pin', async () => {
    const camera = fakeCamera('file:///cache/shot.jpg');
    const photoQueue = new InMemoryPhotoQueue();
    await renderReady({ camera, photoQueue });
    await pickGlass();

    await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));

    await waitFor(() => expect(camera.take).toHaveBeenCalledWith('camera'));
    await waitFor(() =>
      expect(photoQueue.items.get('id-1')).toEqual({
        pinId: 'id-1',
        localUri: 'file:///cache/shot.jpg',
        attempts: 0,
        nextTryAt: 0,
        rejections: 0,
        stuck: false,
        lastError: null,
      }),
    );
    expect(await screen.findByText('Photo added')).toBeTruthy();
  });

  it('can pick one from the photo library instead', async () => {
    const camera = fakeCamera('file:///cache/picked.jpg');
    await renderReady({ camera });
    await pickGlass();

    await fireEvent.press(await screen.findByRole('button', { name: 'Choose photo' }));

    await waitFor(() => expect(camera.take).toHaveBeenCalledWith('library'));
    expect(await screen.findByText('Photo added')).toBeTruthy();
  });

  it('asks to sync once a photo is added, so it can upload', async () => {
    const sync = { run: jest.fn(async () => {}) };
    await renderReady({ sync, camera: fakeCamera('file:///cache/shot.jpg') });
    await pickGlass();
    await waitFor(() => expect(sync.run).toHaveBeenCalledTimes(2));

    await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));

    await waitFor(() => expect(sync.run).toHaveBeenCalledTimes(3));
    await screen.findByText('Photo added');
  });

  it('saves the pin either way: backing out of the camera changes nothing', async () => {
    const pins = new InMemoryPinRepository();
    const photoQueue = new InMemoryPhotoQueue();
    const camera = fakeCamera(null);
    await renderReady({ pins, photoQueue, camera });
    await pickGlass();

    await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));
    await waitFor(() => expect(camera.take).toHaveBeenCalled());
    await act(async () => {});

    expect(photoQueue.items.size).toBe(0);
    expect(pins.pins.has('id-1')).toBe(true);
    expect(screen.queryByText('Photo added')).toBeNull();
  });

  it('undo takes the photo back too', async () => {
    const photoQueue = new InMemoryPhotoQueue();
    await renderReady({ photoQueue, camera: fakeCamera('file:///cache/shot.jpg') });
    await pickGlass();
    await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));
    await screen.findByText('Photo added');

    await fireEvent.press(screen.getByRole('button', { name: /undo/i }));

    await waitFor(() => expect(photoQueue.items.size).toBe(0));
  });

  it('offers no photo for a private behavior log', async () => {
    await renderReady();

    await pickSniffedHard();

    await screen.findByText(/Logged:/);
    expect(screen.queryByRole('button', { name: 'Take photo' })).toBeNull();
  });
  it('keeps the card open while the camera is up, so Undo is still there after', async () => {
    jest.useFakeTimers();
    try {
      let finish: (uri: string | null) => void = () => {};
      const camera = { take: jest.fn(() => new Promise<string | null>((r) => (finish = r))) };
      await renderScreen(<HomeScreen />, { location: fakeLocationService({ current: fix(43, -88) }), camera });
      await act(async () => {});
      await pickGlass();

      await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));
      await act(async () => {
        jest.advanceTimersByTime(30_000);
      });
      expect(screen.getByRole('button', { name: /undo/i })).toBeTruthy();

      await act(async () => {
        finish('file:///cache/shot.jpg');
      });
      expect(await screen.findByText('Photo added')).toBeTruthy();
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });
});
