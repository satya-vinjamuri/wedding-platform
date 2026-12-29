import 'package:cloud_firestore/cloud_firestore.dart';
import '../models/wedding_config.dart';

/// Writes couple edits back to Firestore.
///
/// The couple can edit on the web and in the app at the same time, so the
/// app writes only the fields an editor actually changed. Writing the whole
/// config would overwrite web edits made since the app loaded it, and would
/// also store the app's defaults for fields the couple never set.
class WeddingConfigWriter {
  WeddingConfigWriter({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;
  static const String _collection = 'weddingApps';

  /// Merge-writes the top-level fields that differ between [before] (the
  /// config the editor opened with) and [after]. Does nothing if nothing
  /// changed.
  Future<void> saveChanges(String uid, WeddingConfig before, WeddingConfig after) async {
    final changes = changedFields(before.toMap(), after.toMap());
    if (changes.isEmpty) return;
    await savePartial(uid, changes);
  }

  /// Merge-writes only the given fields.
  Future<void> savePartial(String uid, Map<String, dynamic> fields) async {
    final data = Map<String, dynamic>.from(fields);
    data['updatedAt'] = DateTime.now().toIso8601String();
    await _firestore.collection(_collection).doc(uid).set(data, SetOptions(merge: true));
  }

  /// Publishes or unpublishes the wedding (the flag guest lookups check).
  Future<void> setPublished(String uid, bool isPublished) {
    return savePartial(uid, {'isPublished': isPublished});
  }

  /// Top-level keys of [after] whose values differ from [before].
  static Map<String, dynamic> changedFields(Map<String, dynamic> before, Map<String, dynamic> after) {
    return {
      for (final entry in after.entries)
        if (!_deepEquals(before[entry.key], entry.value)) entry.key: entry.value,
    };
  }

  static bool _deepEquals(Object? a, Object? b) {
    if (a is Map && b is Map) {
      if (a.length != b.length) return false;
      for (final key in a.keys) {
        if (!b.containsKey(key) || !_deepEquals(a[key], b[key])) return false;
      }
      return true;
    }
    if (a is List && b is List) {
      if (a.length != b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!_deepEquals(a[i], b[i])) return false;
      }
      return true;
    }
    return a == b;
  }
}
