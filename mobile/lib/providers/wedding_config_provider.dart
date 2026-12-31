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

  // The open wedding's fixed id (its document id, the owner's uid), for the
  // RSVP routes. Known for weddings opened by code and from the switcher.
  String? _weddingId;
  String? get weddingId => _weddingId;

  /// A wedding opened by its code (as a guest would), rather than one the
  /// signed-in person belongs to.
  bool get isViewingByCode => _currentSlug != null && !_isMemberSession && _state != WeddingLoadState.idle;

  bool get isLoading => _state == WeddingLoadState.loading;
  bool get isLoaded => _state == WeddingLoadState.loaded;
  bool get hasError => _state == WeddingLoadState.error;
  bool get notFound => _state == WeddingLoadState.notFound;

  bool get isOwnerMode => _isOwnerMode;
  String? get ownerUid => _ownerUid;

  // Set while a signed-in member (any role) has a wedding open from the
  // wedding switcher; see AccountProvider.
  bool _isMemberSession = false;
  bool get isMemberSession => _isMemberSession;

  static const _prefKeySlug = 'last_wedding_slug';

  // ── Actions ───────────────────────────────────────────────────────────────

  /// Loads a wedding by slug. Updates state and notifies listeners.
  /// Opened by code it's always a plain guest view, even for someone
  /// signed in: nothing of a wedding they belong to (builder access, their
  /// role) carries over to it.
  Future<void> loadWedding(String slug) async {
    if (slug.trim().isEmpty) return;

    _state = WeddingLoadState.loading;
    _errorMessage = null;
    _currentSlug = slug.trim().toLowerCase();
    _isMemberSession = false;
    _isOwnerMode = false;
    _ownerUid = null;
    _weddingId = null;
    notifyListeners();

    try {
      final result = await _service.fetchBySlug(_currentSlug!);

      if (result == null) {
        _state = WeddingLoadState.notFound;
        _config = null;
      } else {
        _state = WeddingLoadState.loaded;
        _config = result;
        _weddingId = _service.idForSlug(_currentSlug!);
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

  // Signing in (couple, wedding party, guest or vendor) lives in
  // AccountProvider; a signed-in person's wedding loads with loadForMember.

  /// Loads a wedding a signed-in person belongs to, by its fixed id (the
  /// owner's uid), for the wedding switcher. The owner gets their wedding
  /// even unpublished or not yet saved. The owner and its creators/admins
  /// ([canEdit]) get the builder, which saves to this wedding; anyone else
  /// sees it as published.
  Future<void> loadForMember(String weddingId, {required bool isOwner, bool canEdit = false}) async {
    _state = WeddingLoadState.loading;
    _errorMessage = null;
    _isMemberSession = true;
    _isOwnerMode = isOwner || canEdit;
    _ownerUid = isOwner || canEdit ? weddingId : null;
    _currentSlug = null;
    _weddingId = weddingId;
    notifyListeners();

    // The copy saved on this phone from last time shows at once; the
    // up-to-date one replaces it when it arrives.
    var showingSaved = false;
    try {
      final saved = await _service.cachedByOwnerUid(weddingId);
      if (saved != null && _weddingId == weddingId) {
        _config = saved;
        _state = WeddingLoadState.loaded;
        showingSaved = true;
        notifyListeners();
      }
    } catch (_) {
      // No saved copy: wait for the network.
    }

    try {
      final result = await _service.fetchByOwnerUid(weddingId);
      if (_weddingId != weddingId) return; // switched to another wedding meanwhile
      if (result == null && !isOwner) {
        _state = WeddingLoadState.notFound;
        _config = null;
      } else {
        _config = result ?? WeddingConfig.blank();
        _state = WeddingLoadState.loaded;
      }
    } on WeddingDataException catch (e) {
      if (_weddingId != weddingId) return;
      // Offline with a saved copy: keep showing it.
      if (!showingSaved) {
        _state = WeddingLoadState.error;
        _errorMessage = e.message;
      }
    } catch (e) {
      if (_weddingId != weddingId) return;
      if (!showingSaved) {
        _state = WeddingLoadState.error;
        _errorMessage = 'Something went wrong. Please try again.';
      }
    }
    notifyListeners();
  }

  /// Closes the member's wedding without signing out (switching weddings,
  /// or signing out through AccountProvider).
  void unloadMemberWedding() {
    _config = null;
    _state = WeddingLoadState.idle;
    _errorMessage = null;
    _isMemberSession = false;
    _isOwnerMode = false;
    _ownerUid = null;
    _weddingId = null;
    _currentSlug = null;
    _service.clearCache();
    notifyListeners();
  }

  /// Back from a wedding opened by its code, without signing out: forgets
  /// it so the app goes back to where the person came from.
  Future<void> closeViewedWedding() async {
    _config = null;
    _state = WeddingLoadState.idle;
    _errorMessage = null;
    _currentSlug = null;
    _weddingId = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefKeySlug);
    notifyListeners();
  }

  /// Updates the in-memory config immediately (optimistic UI) after a
  /// successful write via `WeddingConfigWriter`, without re-fetching.
  void applyLocalUpdate(WeddingConfig updated) {
    _config = updated;
    notifyListeners();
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
    _weddingId = null;
    _isOwnerMode = false;
    _isMemberSession = false;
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
