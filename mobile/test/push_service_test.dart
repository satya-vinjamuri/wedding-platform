import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_template/services/push_service.dart';

// Firebase Messaging, faked: records topics and hands out a token.
class FakeMessaging implements PushMessaging {
  FakeMessaging({this.allow = true, this.tokenValue = 'device-token-0123456789'});
  final bool allow;
  final String? tokenValue;
  final topics = <String>{};
  final refresh = StreamController<String>.broadcast();
  int permissionAsks = 0;

  @override
  Future<bool> requestPermission() async {
    permissionAsks++;
    return allow;
  }

  @override
  Future<String?> getToken() async => tokenValue;
  @override
  Stream<String> get onTokenRefresh => refresh.stream;
  @override
  Future<void> subscribeToTopic(String topic) async => topics.add(topic);
  @override
  Future<void> unsubscribeFromTopic(String topic) async => topics.remove(topic);
}

void main() {
  late List<http.Request> calls;
  late StreamController<String?> auth;
  late FakeMessaging messaging;

  PushService service({bool allow = true, String? signedInToken = 'id-token'}) {
    messaging = FakeMessaging(allow: allow);
    return PushService(
      messaging: messaging,
      client: MockClient((r) async {
        calls.add(r);
        return http.Response('{"ok":true}', 200);
      }),
      idToken: () async => signedInToken,
      signedInUid: auth.stream,
      platform: 'ios',
    );
  }

  Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 10));

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    calls = [];
    auth = StreamController<String?>.broadcast();
  });

  test('wedding topics match the backend', () {
    expect(pushTopicFor('2avtf4DSC4drDTjUeAAIeFmrSWj2'), 'wedding-2avtf4DSC4drDTjUeAAIeFmrSWj2');
    expect(pushTopicFor('a/b c#d'), 'wedding-abcd');
  });

  test('signing in registers this phone with the backend, once per account', () async {
    final push = service();
    await push.start();
    auth.add('uid-1');
    await settle();
    auth.add('uid-1');
    await settle();
    expect(calls, hasLength(1));
    expect(calls.single.url.path, '/api/push/devices');
    expect(calls.single.headers['Authorization'], 'Bearer id-token');
    expect(jsonDecode(calls.single.body), {'token': 'device-token-0123456789', 'platform': 'ios'});
  });

  test('a new token is registered again; signing out removes the phone', () async {
    final push = service();
    await push.start();
    auth.add('uid-1');
    await settle();
    messaging.refresh.add('device-token-NEW-0123456789');
    await settle();
    await push.unregister();
    expect(calls.map((c) => c.url.path), ['/api/push/devices', '/api/push/devices', '/api/push/devices/remove']);
    expect(jsonDecode(calls[1].body)['token'], 'device-token-NEW-0123456789');
    expect(jsonDecode(calls[2].body), {'token': 'device-token-NEW-0123456789'});
  });

  test('following a wedding swaps topics, and none when it closes', () async {
    final push = service();
    await push.start();
    await push.followWedding('w1');
    expect(messaging.topics, {'wedding-w1'});
    await push.followWedding('w2');
    expect(messaging.topics, {'wedding-w2'});
    await push.followWedding(null);
    expect(messaging.topics, isEmpty);
  });

  test('a wedding opened before permission is followed once it is allowed', () async {
    final push = service();
    await push.followWedding('w1');
    expect(messaging.topics, isEmpty);
    await push.start();
    expect(messaging.topics, {'wedding-w1'});
  });

  test('notifications refused: no topics, nothing sent to the backend', () async {
    final push = service(allow: false);
    await push.start();
    await push.followWedding('w1');
    auth.add('uid-1');
    await settle();
    expect(messaging.topics, isEmpty);
    expect(calls, isEmpty);
    expect(push.allowed, isFalse);
  });

  test('start runs once', () async {
    final push = service();
    await push.start();
    await push.start();
    expect(messaging.permissionAsks, 1);
  });
}
