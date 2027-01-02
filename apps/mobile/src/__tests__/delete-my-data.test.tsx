import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { Pin } from '@dog-hazard-map/core';
import HomeScreen from '../app/index';
import { InMemoryPinRepository, TEST_NOW, fakeAccount, fakeLocationService, fix } from '../test-utils/fakes';
import { renderScreen } from '../test-utils/renderScreen';

const glass: Pin = {
  id: 'glass-1',
  categoryId: 'hazard',
  optionId: 'glass',
  latitude: 43,
  longitude: -88,
  accuracyMeters: 5,
  approximate: false,
  createdAt: TEST_NOW,
  updatedAt: TEST_NOW,
  expiresAt: TEST_NOW + 86_400_000,
  state: 'live',
  ghostStrength: null,
  lastGhostPassAt: null,
  aggressionLevel: null,
  lastReportAt: null,
  aggressionDecayFrom: null,
  photoPath: null,
  deleted: false,
};

async function openSettingsWith(account = fakeAccount()) {
  const pins = new InMemoryPinRepository([glass]);
  const location = fakeLocationService({ current: fix(43, -88) });
  await renderScreen(<HomeScreen />, { pins, location, account });
  await screen.findByTestId('pin-glass-1');
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
  return { account, pins };
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Delete my data', () => {
  it('asks first, saying what goes and that it cannot be undone', async () => {
    const { account } = await openSettingsWith();

    await press('Delete my data');

    expect(screen.getByText(/pins, dog log and photos/)).toBeTruthy();
    expect(screen.getByText(/can't be undone/)).toBeTruthy();
    expect(account.deleteAllData).not.toHaveBeenCalled();
  });

  it('Cancel deletes nothing', async () => {
    const { account } = await openSettingsWith();
    await press('Delete my data');

    await press('Cancel');

    expect(account.deleteAllData).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete my data' })).toBeTruthy();
  });

  it('Delete everything deletes it all, says so, and clears the map', async () => {
    const { account, pins } = await openSettingsWith();
    await press('Delete my data');

    // What the real delete does to the phone: nothing is left to load.
    account.deleteAllData.mockImplementation(async () => {
      pins.pins.clear();
    });
    await press('Delete everything');

    await waitFor(() => expect(account.deleteAllData).toHaveBeenCalled());
    expect(await screen.findByText('All your data was deleted.')).toBeTruthy();
    await press('Done');
    await waitFor(() => expect(screen.queryByTestId('pin-glass-1')).toBeNull());
  });

  it('says when it could not delete, and that nothing was lost', async () => {
    await openSettingsWith(fakeAccount(true));
    await press('Delete my data');

    await press('Delete everything');

    expect(await screen.findByText(/Couldn't delete right now/)).toBeTruthy();
    expect(screen.getByText(/Nothing was deleted/)).toBeTruthy();
  });
});
