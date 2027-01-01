import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { PHOTO_JPEG_QUALITY, resizeToFit } from '@dog-hazard-map/core';
import type { PhotoCamera } from '../services/AppServices';

/**
 * Takes or picks one photo, then shrinks it on the phone (long edge 1600 px,
 * JPEG 70%) so uploads stay small. Returns the shrunk file, or null if the
 * person backed out or said no to the camera.
 */
export const expoCamera: PhotoCamera = {
  async take(source) {
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return null;
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    } else {
      // The system photo picker needs no library permission: it only hands over what was picked.
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    }
    if (result.canceled || result.assets.length === 0) return null;

    const photo = result.assets[0];
    const context = ImageManipulator.manipulate(photo.uri);
    const size = resizeToFit({ width: photo.width, height: photo.height });
    if (size) context.resize(size);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: PHOTO_JPEG_QUALITY, format: SaveFormat.JPEG });
    return saved.uri;
  },
};
