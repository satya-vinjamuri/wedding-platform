import 'dart:async';
import 'dart:convert';
import 'dart:io' show Platform;

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'members_service.dart' show backendBaseUrl;

/// The FCM topic for a wedding's announcements. Must match the backend's
/// topicFor (backend/lib/push.js).
String pushTopicFor(String weddingId) =>
    'wedding-${weddingId.replaceAll(RegExp(r'[^A-Za-z0-9_.~-]'), '')}';

/// The Android channel the backend's messages name (android.notification.channelId).
const String pushChannelId = 'wedding_updates';

/// What PushService needs from Firebase Messaging: an interface so tests
/// can stand in for it.
abstract class PushMessaging {
  /// Asks to show notifications. Returns whether they're allowed.
  Future<bool> requestPermission();
  Future<String?> getToken();
  Stream<String> get onTokenRefresh;
  Future<void> subscribeToTopic(String topic);
  Future<void> unsubscribeFromTopic(String topic);
}

class FirebasePushMessaging implements PushMessaging {
  FirebaseMessaging get _m => FirebaseMessaging.instance;

  @override
  Future<bool> requestPermission() async {
    final s = await _m.requestPermission(alert: true, badge: true, sound: true);
    // iPhones: show a notification even while the app is open.
    await _m.setForegroundNotificationPresentationOptions(alert: true, badge: true, sound: true);
    return s.authorizationStatus == AuthorizationStatus.authorized ||
        s.authorizationStatus == AuthorizationStatus.provisional;
  }

  @override
  Future<String?> getToken() async {
    // On iPhones FCM needs the APNs token first; it can lag a moment.
    if (!kIsWeb && Platform.isIOS) {
      for (var i = 0; i < 10 && await _m.getAPNSToken() == null; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 500));
      }
      if (await _m.getAPNSToken() == null) return null;
    }
    return _m.getToken();
  }

  @override
  Stream<String> get onTokenRefresh => _m.onTokenRefresh;

  @override
  Future<void> subscribeToTopic(String topic) => _m.subscribeToTopic(topic);

  @override
  Future<void> unsubscribeFromTopic(String topic) => _m.unsubscribeFromTopic(topic);
}

/// Push notifications (Firebase Cloud Messaging):
/// - Following the open wedding's topic, for the couple's announcements.
/// - Registering this phone's token with the backend while signed in, so a
///   push can reach one person (the test push).
///
/// Nothing here may stop the app: every failure is logged and ignored.
class PushService {
  PushService({
    PushMessaging? messaging,
    http.Client? client,
    Future<String?> Function()? idToken,
    Stream<String?>? signedInUid,
    String? platform,
  })  : _messaging = messaging ?? FirebasePushMessaging(),
        _client = client ?? http.Client(),
        _idToken = idToken ?? (() async => FirebaseAuth.instance.currentUser?.getIdToken()),
        _signedInUid = signedInUid ?? FirebaseAuth.instance.authStateChanges().map((u) => u?.uid),
        _platform = platform ?? (kIsWeb ? 'other' : (Platform.isIOS ? 'ios' : (Platform.isAndroid ? 'android' : 'other')));

  static PushService? _instance;
  static PushService get instance => _instance ??= PushService();

  static const _prefTopic = 'push_topic';

  final PushMessaging _messaging;
  final http.Client _client;
  final Future<String?> Function() _idToken;
  final Stream<String?> _signedInUid;
  final String _platform;

  bool _started = false;
  bool _allowed = false;
  String? _token;
  String? _registeredUid;
  String? _wantWedding;
  final List<StreamSubscription<dynamic>> _subs = [];

  bool get allowed => _allowed;
  String? get token => _token;

  /// Asks for permission, then keeps the token registered while signed in.
  Future<void> start() async {
    if (_started) return;
    _started = true;
    try {
      _allowed = await _messaging.requestPermission();
      if (!_allowed) return;
      if (_wantWedding != null) await followWedding(_wantWedding);
      _token = await _messaging.getToken();
      _subs.add(_messaging.onTokenRefresh.listen((t) async {
        _token = t;
        if (_registeredUid != null) await _register();
      }));
      _subs.add(_signedInUid.listen((uid) async {
        if (uid == null) {
          _registeredUid = null;
        } else if (uid != _registeredUid) {
          _registeredUid = uid;
          await _register();
        }
      }));
    } catch (e) {
      debugPrint('Push setup failed: $e');
    }
  }

  /// Follow this wedding's announcements (and stop following the last one).
  /// Null: follow none.
  Future<void> followWedding(String? weddingId) async {
    _wantWedding = weddingId;
    try {
      final prefs = await SharedPreferences.getInstance();
      final previous = prefs.getString(_prefTopic);
      final next = weddingId == null || weddingId.isEmpty ? null : pushTopicFor(weddingId);
      if (previous == next && (next == null || _allowed)) return;
      if (previous != null) await _messaging.unsubscribeFromTopic(previous);
      if (next != null && _allowed) {
        await _messaging.subscribeToTopic(next);
        await prefs.setString(_prefTopic, next);
      } else {
        await prefs.remove(_prefTopic);
      }
    } catch (e) {
      debugPrint('Could not follow the wedding for push: $e');
    }
  }

  /// Before signing out: this phone stops getting the account's pushes.
  Future<void> unregister() async {
    final token = _token;
    _registeredUid = null;
    if (token == null) return;
    await _post('/api/push/devices/remove', {'token': token});
  }

  Future<void> _register() async {
    final token = _token;
    if (token == null) return;
    await _post('/api/push/devices', {'token': token, 'platform': _platform});
  }

  Future<void> _post(String path, Map<String, String> body) async {
    try {
      final idToken = await _idToken();
      if (idToken == null) return;
      final res = await _client
          .post(Uri.parse('$backendBaseUrl$path'),
              headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $idToken'},
              body: jsonEncode(body))
          .timeout(const Duration(seconds: 30));
      if (res.statusCode >= 400) debugPrint('Push $path: ${res.statusCode}');
    } catch (e) {
      debugPrint('Push $path failed: $e');
    }
  }

  Future<void> dispose() async {
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
  }
}

/// Android doesn't show a push while the app is open: show it as a local
/// notification, on the channel the backend's messages name.
Future<void> showPushesInForeground() async {
  if (kIsWeb || !Platform.isAndroid) return;
  try {
    final local = FlutterLocalNotificationsPlugin();
    await local.initialize(const InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
    ));
    const channel = AndroidNotificationChannel(pushChannelId, 'Wedding updates',
        description: 'Announcements from the couple', importance: Importance.high);
    await local
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(channel);
    FirebaseMessaging.onMessage.listen((m) {
      final n = m.notification;
      if (n == null) return;
      local.show(
        m.hashCode,
        n.title,
        n.body,
        NotificationDetails(
          android: AndroidNotificationDetails(channel.id, channel.name,
              channelDescription: channel.description, importance: Importance.high, priority: Priority.high),
        ),
      );
    });
  } catch (e) {
    debugPrint('Foreground pushes unavailable: $e');
  }
}
