import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import {
  InMemoryPhotoDeletionQueue,
  InMemoryPhotoQueue,
  InMemoryPinRepository,
  TEST_NOW,
  fakeCamera,
  fakeLocationService,
  fix,
} from '../test-utils/fakes';
import { pickGlass } from '../test-utils/gestures';
import { renderScreen } from '../test-utils/renderScreen';

const DAY = 24 * 60 * 60 * 1000;

const pin = (over: Partial<Pin>): Pin => ({
  id: 'glass-1',
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 43.0005,
  longitude: -88.0005,
  accuracyMeters: 5,
  approximate: true,
  createdAt: TEST_NOW - 2 * DAY,
  updatedAt: TEST_NOW - 2 * DAY,
  expiresAt: TEST_NOW + 12 * DAY,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
  ...over,
});

async function renderWith(pins: Pin[], extra: Parameters<typeof renderScreen>[1] = {}) {
  const repo = new InMemoryPinRepository(pins);
  const location = fakeLocationService({ current: fix(43, -88) });
  const result = await renderScreen(<HomeScreen />, { pins: repo, location, ...extra });
  await waitFor(() => expect(location.watchPosition).toHaveBeenCalled());
  return { ...result, repo };
}

const tapPin = async (id: string) => fireEvent.press(await screen.findByTestId(`pin-${id}`));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Empty map', () => {
  it('says there are no pins yet, and how to add one', async () => {
    await renderWith([]);

    expect(await screen.findByText('No pins yet')).toBeTruthy();
    expect(screen.getByText(/Press and hold on the map/)).toBeTruthy();
  });

  it('goes away once there is a pin', async () => {
    await renderWith([]);
    await screen.findByText('No pins yet');

    await pickGlass();

    await waitFor(() => expect(screen.queryByText('No pins yet')).toBeNull());
  });

  it('is not shown when there are pins', async () => {
    await renderWith([pin({})]);
    await screen.findByTestId('pin-glass-1');

    expect(screen.queryByText('No pins yet')).toBeNull();
  });
});

describe('Tapping a pin', () => {
  it('opens its details, and Close puts them away', async () => {
    await renderWith([pin({})]);

    await tapPin('glass-1');

    expect(screen.getByText('Glass')).toBeTruthy();
    expect(screen.getByText('in 12 days')).toBeTruthy();
    expect(screen.getByText('approximate')).toBeTruthy();

    await press('Close');
    expect(screen.queryByText('in 12 days')).toBeNull();
  });

  it('Clear pin turns an older pin into a ghost', async () => {
    const { repo } = await renderWith([pin({})]);
    await tapPin('glass-1');

    await press('Clear pin');

    await waitFor(() => expect(repo.pins.get('glass-1')?.state).toBe('ghost'));
    expect(screen.getByTestId('pin-glass-1').props.opacity).toBeLessThan(1);
  });

  it('Clear pin erases one logged in the last 10 minutes', async () => {
    const { repo } = await renderWith([pin({ createdAt: TEST_NOW - 60_000 })]);
    await tapPin('glass-1');

    await press('Clear pin');

    await waitFor(() => expect(repo.erase).toHaveBeenCalledWith('glass-1', TEST_NOW));
    expect(screen.queryByTestId('pin-glass-1')).toBeNull();
  });

  it('Remove clears a ghost for good', async () => {
    const { repo } = await renderWith([pin({ state: 'ghost', ghostStrength: 2 })]);
    await tapPin('glass-1');
    expect(screen.getByText('Glass (faded)')).toBeTruthy();

    await press('Remove');

    await waitFor(() => expect(repo.pins.get('glass-1')?.state).toBe('cleared'));
    expect(screen.queryByTestId('pin-glass-1')).toBeNull();
  });

  it('Report again raises an aggressive animal by one, once a day', async () => {
    const dog = pin({
      id: 'dog-1',
      optionId: 'aggressive-animal',
      expiresAt: null,
      aggressionLevel: 3,
      lastReportAt: TEST_NOW - 3 * DAY,
      aggressionDecayFrom: TEST_NOW - 3 * DAY,
    });
    const { repo } = await renderWith([dog]);
    await tapPin('dog-1');

    await press('Report again');
    await waitFor(() => expect(repo.pins.get('dog-1')?.aggressionLevel).toBe(4));
    expect(screen.getByText('Level 4 of 9 · red')).toBeTruthy();

    await press('Report again');
    expect(await screen.findByText('Already reported today')).toBeTruthy();
    expect(repo.pins.get('dog-1')?.aggressionLevel).toBe(4);
  });
});

describe('Moving a pin', () => {
  it('lines the pin up with the middle of the map, then saves the new spot', async () => {
    const { repo } = await renderWith([pin({})]);
    await tapPin('glass-1');

    await press('Move');
    expect(screen.getByText('Drag the map to line up the pin')).toBeTruthy();

    await press('Put it here');

    // The test map says the middle of the screen is 40.5, -80.5.
    await waitFor(() => expect(repo.pins.get('glass-1')).toMatchObject({ latitude: 40.5, longitude: -80.5, approximate: false }));
    expect(screen.queryByText('Drag the map to line up the pin')).toBeNull();
  });

  it('Cancel leaves it where it was', async () => {
    const { repo } = await renderWith([pin({})]);
    await tapPin('glass-1');
    await press('Move');

    await press('Cancel');

    expect(repo.pins.get('glass-1')?.latitude).toBe(43.0005);
    expect(repo.save).not.toHaveBeenCalled();
  });
});

describe('Photos on the pin sheet', () => {
  it('shows the photo when the pin has one', async () => {
    const photoSource = jest.fn(async (p: Pin) => (p.photoPath ? { uri: `https://photos/${p.photoPath}` } : null));
    await renderWith([pin({ photoPath: 'user-1/glass-1.jpg' })], { photoSource });
    await tapPin('glass-1');

    const photo = await screen.findByTestId('pin-photo');
    expect(photo.props.source).toEqual({ uri: 'https://photos/user-1/glass-1.jpg' });
  });

  it('offers to add one when it has none', async () => {
    const camera = fakeCamera('file:///cache/later.jpg');
    const photoQueue = new InMemoryPhotoQueue();
    await renderWith([pin({})], { camera, photoQueue });
    await tapPin('glass-1');

    await press('Take photo');

    await waitFor(() => expect(photoQueue.items.get('glass-1')?.localUri).toBe('file:///cache/later.jpg'));
    expect(await screen.findByText('Photo added')).toBeTruthy();
  });
});

describe('Deleting photos', () => {
  const withPhoto = (over: Partial<Pin> = {}) => pin({ photoPath: 'user-1/glass-1.jpg', ...over });

  it('erasing a pin deletes its uploaded photo from storage', async () => {
    const photoDeletions = new InMemoryPhotoDeletionQueue();
    await renderWith([withPhoto({ createdAt: TEST_NOW - 60_000 })], { photoDeletions });
    await tapPin('glass-1');

    await press('Clear pin');

    await waitFor(() => expect(photoDeletions.items.has('user-1/glass-1.jpg')).toBe(true));
  });

  it('turning a pin into a ghost keeps its photo, since it can come back', async () => {
    const photoDeletions = new InMemoryPhotoDeletionQueue();
    const { repo } = await renderWith([withPhoto()], { photoDeletions });
    await tapPin('glass-1');

    await press('Clear pin');

    await waitFor(() => expect(repo.pins.get('glass-1')?.state).toBe('ghost'));
    expect(repo.pins.get('glass-1')?.photoPath).toBe('user-1/glass-1.jpg');
    expect(photoDeletions.items.size).toBe(0);
  });

  it('removing a ghost for good deletes its photo and forgets it on the pin', async () => {
    const photoDeletions = new InMemoryPhotoDeletionQueue();
    const { repo } = await renderWith([withPhoto({ state: 'ghost', ghostStrength: 1 })], { photoDeletions });
    await tapPin('glass-1');

    await press('Remove');

    await waitFor(() => expect(photoDeletions.items.has('user-1/glass-1.jpg')).toBe(true));
    expect(repo.pins.get('glass-1')).toMatchObject({ state: 'cleared', photoPath: null });
  });

  it('a photo still waiting to upload is just dropped', async () => {
    const photoQueue = new InMemoryPhotoQueue();
    const photoDeletions = new InMemoryPhotoDeletionQueue();
    await photoQueue.add({ pinId: 'glass-1', localUri: 'file:///x.jpg', attempts: 0, nextTryAt: 0, rejections: 0, stuck: false, lastError: null });
    await renderWith([pin({ createdAt: TEST_NOW - 60_000 })], { photoQueue, photoDeletions });
    await tapPin('glass-1');

    await press('Clear pin');

    await waitFor(() => expect(photoQueue.items.size).toBe(0));
    expect(photoDeletions.items.size).toBe(0);
  });

  it('Remove photo deletes just the photo and keeps the pin', async () => {
    const photoDeletions = new InMemoryPhotoDeletionQueue();
    const photoSource = jest.fn(async (p: Pin) => (p.photoPath ? { uri: `https://photos/${p.photoPath}` } : null));
    const { repo } = await renderWith([withPhoto()], { photoDeletions, photoSource });
    await tapPin('glass-1');
    await screen.findByTestId('pin-photo');

    await press('Remove photo');

    await waitFor(() => expect(photoDeletions.items.has('user-1/glass-1.jpg')).toBe(true));
    expect(repo.pins.get('glass-1')).toMatchObject({ state: 'live', photoPath: null });
    await waitFor(() => expect(screen.queryByTestId('pin-photo')).toBeNull());
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeTruthy();
  });
});
