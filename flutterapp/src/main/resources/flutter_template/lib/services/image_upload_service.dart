import 'dart:io';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

/// Picks and uploads images for the in-app builder.
///
/// Mirrors the Storage path convention `saveFormToFirestore.ts` uses on
/// the web, so images uploaded from either platform live in the same
/// place and overwrite the same slot (e.g. re-uploading a background
/// image from the app replaces the one uploaded from web):
///   weddingApps/{uid}/backgroundImage.jpg
///   weddingApps/{uid}/saveTheDateImage.jpg
///   weddingApps/{uid}/storySection_{uuid}.jpg
///   weddingApps/{uid}/party_{role}_{uuid}.jpg
/// Story and party photos get unique names: index-based names let a new
/// upload overwrite the photo of whoever moved into that slot after a delete.
class ImageUploadService {
  ImageUploadService({FirebaseStorage? storage, ImagePicker? picker})
      : _storage = storage ?? FirebaseStorage.instance,
        _picker = picker ?? ImagePicker();

  final FirebaseStorage _storage;
  final ImagePicker _picker;

  /// Opens the gallery picker. Returns null if the user cancels.
  Future<File?> pickImage() async {
    final picked = await _picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 85,
      maxWidth: 1600,
    );
    if (picked == null) return null;
    return File(picked.path);
  }

  Future<String> _upload(String uid, String filename, File file) async {
    final ref = _storage.ref('weddingApps/$uid/$filename');
    await ref.putFile(file);
    return ref.getDownloadURL();
  }

  Future<String> uploadBackgroundImage(String uid, File file) =>
      _upload(uid, 'backgroundImage.jpg', file);

  Future<String> uploadSaveTheDateImage(String uid, File file) =>
      _upload(uid, 'saveTheDateImage.jpg', file);

  Future<String> uploadStorySectionImage(String uid, File file) =>
      _upload(uid, 'storySection_${const Uuid().v4()}.jpg', file);

  Future<String> uploadPartyMemberImage(String uid, String role, File file) =>
      _upload(uid, 'party_${role}_${const Uuid().v4()}.jpg', file);
}
