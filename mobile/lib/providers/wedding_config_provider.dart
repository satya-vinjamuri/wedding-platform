import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/wedding_config.dart';
import '../services/wedding_data_service.dart';
import '../services/auth_service.dart';

/// The state a wedding load operation can be in.
enum WeddingLoadState { idle, loading, loaded, notFound, error }

/// Holds the currently active wedding configuration and manages loading state.
///
/// Consumed by all screens via:
///   context.watch<WeddingConfigProvider>()  — rebuilds on change
///   context.read<WeddingConfigProvider>()   — one-time read, no rebuild
///
/// The loaded slug is persisted in SharedPreferences so the app can
/// auto-reload the last-used wedding on the next launch.
class WeddingConfigProvider extends ChangeNotifier {
  WeddingConfigProvider({WeddingDataService? service, AuthService? authService})
      : _service = service ?? WeddingDataService(),
        _authService = authService ?? AuthService();

  final WeddingDataService _service;
  final AuthService _authService;

  // ── State ─────────────────────────────────────────────────────────────────
  WeddingLoadState _state = WeddingLoadState.idle;
  WeddingConfig? _config;
  String? _errorMessage;
  String? _currentSlug;

  // ── Owner/couple mode state ──────────────────────────────────────────────
  // Set when a couple logs in (Phase 2R). When true, `config` is loaded by
  // Firebase Auth uid (bypassing isPublished) instead of by guest slug, and
  // the app routes to the in-app builder instead of the read-only viewer.
  bool _isOwnerMode = false;
  String? _ownerUid;

  // ── Public getters ────────────────────────────────────────────────────────
  WeddingLoadState get state => _state;
  WeddingConfig? get config => _config;
  String? get errorMessage => _errorMessage;
  String? get currentSlug => _currentSlug;

  bool get isLoading => _state == WeddingLoadState.loading;
  bool get isLoaded => _state == WeddingLoadState.loaded;
  bool get hasError => _state == WeddingLoadState.error;
  bool get notFound => _state == WeddingLoadState.notFound;

  bool get isOwnerMode => _isOwnerMode;
  String? get ownerUid => _ownerUid;

  static const _prefKeySlug = 'last_wedding_slug';

  // ── Actions ───────────────────────────────────────────────────────────────

  /// Loads a wedding by slug. Updates state and notifies listeners.
  Future<void> loadWedding(String slug) async {
    if (slug.trim().isEmpty) return;

    _state = WeddingLoadState.loading;
    _errorMessage = null;
    _currentSlug = slug.trim().toLowerCase();
    notifyListeners();

    try {
      final result = await _service.fetchBySlug(_currentSlug!);

      if (result == null) {
        _state = WeddingLoadState.notFound;
        _config = null;
      } else {
        _state = WeddingLoadState.loaded;
        _config = result;
        await _persistSlug(_currentSlug!);
      }
    } on WeddingDataException catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = e.message;
      _config = null;
    } catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = 'Something went wrong. Please try again.';
      _config = null;
    }

    notifyListeners();
  }

  /// Loads a wedding for the authenticated owner (bypasses isPublished check).
  Future<void> loadWeddingAsOwner(String slug) async {
    if (slug.trim().isEmpty) return;

    _state = WeddingLoadState.loading;
    _errorMessage = null;
    _currentSlug = slug.trim().toLowerCase();
    notifyListeners();

    try {
      final result = await _service.fetchBySlugForOwner(_currentSlug!);

      if (result == null) {
        _state = WeddingLoadState.notFound;
        _config = null;
      } else {
        _state = WeddingLoadState.loaded;
        _config = result;
        await _persistSlug(_currentSlug!);
      }
    } on WeddingDataException catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = e.message;
    } catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = 'Something went wrong. Please try again.';
    }

    notifyListeners();
  }

  /// Checks SharedPreferences for a previously used slug and auto-loads it.
  /// Call this at app startup to restore the last-used wedding.
  Future<String?> tryRestoreLastWedding() async {
    final prefs = await SharedPreferences.getInstance();
    final savedSlug = prefs.getString(_prefKeySlug);
    return savedSlug; // Caller decides whether to auto-load
  }

  // ── Owner/couple auth actions (Phase 2R) ─────────────────────────────────

  /// Logs a couple in with their weddesigner.io email/password, then loads
  /// (or initializes) their wedding by uid instead of by slug. Throws
  /// [AuthException] on bad credentials — callers should catch and surface
  /// `e.message` in the UI.
  Future<void> loginAsOwner(String email, String password) async {
    final user = await _authService.login(email, password); // throws on failure
    await loadOwnerWeddingByUid(user.uid);
  }

  /// Creates a new couple account. Does NOT log the couple in or load a
  /// wedding — matches the web flow, which requires email verification
  /// before the account can be used. Throws [AuthException] on failure.
  Future<void> signupAsOwner({
    required String email,
    required String password,
    required String name,
  }) {
    return _authService.signup(email: email, password: password, name: name);
  }

  /// Loads the currently signed-in Firebase user's wedding, if any is
  /// already logged in (e.g. returning to the app after a previous
  /// session). Returns false if nobody is signed in.
  Future<bool> tryRestoreOwnerSession() async {
    final user = _authService.currentUser;
    if (user == null) return false;
    await loadOwnerWeddingByUid(user.uid);
    return true;
  }

  /// Loads a wedding by the owner's Firebase Auth uid. If no doc exists
  /// yet (brand new couple who hasn't saved anything), seeds a blank
  /// config so the builder has something to start from — the doc itself
  /// is only created in Firestore on first save via `WeddingConfigWriter`.
  Future<void> loadOwnerWeddingByUid(String uid) async {
    _state = WeddingLoadState.loading;
    _errorMessage = null;
    _isOwnerMode = true;
    _ownerUid = uid;
    notifyListeners();

    try {
      final result = await _service.fetchByOwnerUid(uid);
      _config = result ?? WeddingConfig.blank();
      _state = WeddingLoadState.loaded;
    } on WeddingDataException catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = e.message;
    } catch (e) {
      _state = WeddingLoadState.error;
      _errorMessage = 'Something went wrong. Please try again.';
    }

    notifyListeners();
  }

  /// Updates the in-memory config immediately (optimistic UI) after a
  /// successful write via `WeddingConfigWriter`, without re-fetching.
  void applyLocalUpdate(WeddingConfig updated) {
    _config = updated;
    notifyListeners();
  }

  /// Deletes the couple's account and everything in it, then returns to the
  /// entry screen. Throws [AuthException] (e.g. wrong password) on failure.
  Future<void> deleteOwnerAccount(String password) async {
    await _authService.deleteAccount(password);
    await clearWedding();
  }

  /// Clears the current wedding and returns the user to the entry screen.
  /// Signs out of Firebase Auth too if the session was in owner mode.
  Future<void> clearWedding() async {
    if (_isOwnerMode) {
      await _authService.signOut();
    }

    _config = null;
    _state = WeddingLoadState.idle;
    _errorMessage = null;
    _currentSlug = null;
    _isOwnerMode = false;
    _ownerUid = null;
    _service.clearCache();

    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefKeySlug);

    notifyListeners();
  }

  /// Refreshes the current wedding from Firestore (bypasses cache).
  Future<void> refresh() async {
    if (_currentSlug == null) return;
    _service.invalidate(_currentSlug!);
    await loadWedding(_currentSlug!);
  }

  // ── Private ───────────────────────────────────────────────────────────────
  Future<void> _persistSlug(String slug) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKeySlug, slug);
  }
}
