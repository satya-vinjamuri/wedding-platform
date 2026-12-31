import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;

import '../models/wedding_role.dart';

/// The backend this build talks to. Override for local testing with
/// `flutter run --dart-define=BACKEND_URL=http://10.0.2.2:4000` (Android
/// emulator) or `http://localhost:4000` (iOS simulator).
const String backendBaseUrl = String.fromEnvironment(
  'BACKEND_URL',
  defaultValue: 'https://wedding-platform.onrender.com',
);

/// Someone in a wedding, as the couple's People screen lists them.
class WeddingMember {
  final String uid;
  final WeddingRole role;
  final String displayName;
  final String email;
  final String vendorCategory;
  final bool isOwner;

  const WeddingMember({
    required this.uid,
    required this.role,
    required this.displayName,
    this.email = '',
    this.vendorCategory = '',
    this.isOwner = false,
  });

  static WeddingMember? fromJson(Map<String, dynamic> json) {
    final role = WeddingRole.fromWire(json['role'] as String?);
    if (role == null) return null;
    return WeddingMember(
      uid: json['uid'] as String? ?? '',
      role: role,
      displayName: json['displayName'] as String? ?? '',
      email: json['email'] as String? ?? '',
      vendorCategory: json['vendorCategory'] as String? ?? '',
      isOwner: json['isOwner'] == true,
    );
  }
}

/// An invitation that hasn't been used yet.
class WeddingInvite {
  final String code;
  final WeddingRole role;
  final String name;
  final String vendorCategory;

  const WeddingInvite({
    required this.code,
    required this.role,
    this.name = '',
    this.vendorCategory = '',
  });

  static WeddingInvite? fromJson(Map<String, dynamic> json) {
    final role = WeddingRole.fromWire(json['role'] as String?);
    if (role == null) return null;
    return WeddingInvite(
      code: json['code'] as String? ?? '',
      role: role,
      name: json['name'] as String? ?? '',
      vendorCategory: json['vendorCategory'] as String? ?? '',
    );
  }

  /// "ABCD-EFGH": easier to read out and type.
  String get displayCode =>
      code.length == 8 ? '${code.substring(0, 4)}-${code.substring(4)}' : code;

  /// What the couple send the person.
  String shareMessage(String weddingTitle) =>
      "You're invited to join $weddingTitle on WedDesigner as ${role.label.toLowerCase()}. "
      'Get the WedDesigner app, sign in or create an account, tap "Join a wedding" '
      'and enter the code $displayCode';
}

class WeddingPeople {
  final List<WeddingMember> members;
  final List<WeddingInvite> invites;
  const WeddingPeople(this.members, this.invites);
}

/// Calls the backend's /api/members routes (backend/routes/members.js) as
/// the signed-in person.
/// Starts waking the backend as the app opens. On Render's plan it sleeps
/// when idle and takes ~15 s to answer the first request; by the time
/// someone has typed a code or opened their weddings it is ready. Nothing
/// waits for this, and any failure is ignored.
void wakeBackend({http.Client? client}) {
  final c = client ?? http.Client();
  c
      .get(Uri.parse('$backendBaseUrl/api/codes/rules'))
      .timeout(const Duration(seconds: 30))
      .then((_) {}, onError: (_) {})
      .whenComplete(() {
    if (client == null) c.close();
  });
}

class MembersService {
  MembersService({http.Client? client, Future<String?> Function()? idToken})
      : _client = client ?? http.Client(),
        _idToken = idToken ?? (() async => FirebaseAuth.instance.currentUser?.getIdToken());

  final http.Client _client;
  final Future<String?> Function() _idToken;

  Future<dynamic> _send(String method, String path, [Map<String, dynamic>? body]) async {
    final token = await _idToken();
    if (token == null) throw const MembersException('Please sign in again.');
    final uri = Uri.parse('$backendBaseUrl/api/members$path');
    final headers = {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'};

    http.Response res;
    try {
      res = method == 'GET'
          ? await _client.get(uri, headers: headers)
          : await _client.post(uri, headers: headers, body: jsonEncode(body ?? {}));
    } catch (_) {
      throw const MembersException("Couldn't reach WedDesigner. Check your connection and try again.");
    }

    dynamic json;
    try {
      json = jsonDecode(res.body);
    } catch (_) {
      json = null;
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return json;
    final message = json is Map && json['error'] is String
        ? json['error'] as String
        : 'Something went wrong. Please try again.';
    throw MembersException(message, status: res.statusCode);
  }

  /// Every wedding the signed-in person belongs to.
  Future<({List<WeddingMembership> weddings, bool hasOwnWedding})> myWeddings() async {
    final json = await _send('GET', '/me') as Map<String, dynamic>;
    final list = (json['weddings'] as List? ?? const [])
        .map((w) => WeddingMembership.fromJson(Map<String, dynamic>.from(w as Map)))
        .whereType<WeddingMembership>()
        .toList();
    return (weddings: list, hasOwnWedding: json['hasOwnWedding'] == true);
  }

  Future<WeddingMembership> join(String code) async {
    final json = await _send('POST', '/join', {'code': code}) as Map<String, dynamic>;
    final m = WeddingMembership.fromJson(Map<String, dynamic>.from(json['wedding'] as Map));
    if (m == null) throw const MembersException('Please update the app to join this wedding.');
    return m;
  }

  Future<void> leave(String weddingId) => _send('POST', '/${Uri.encodeComponent(weddingId)}/leave');

  Future<void> deleteMyData() => _send('POST', '/me/delete-data');

  Future<WeddingPeople> people(String weddingId) async {
    final json = await _send('GET', '/${Uri.encodeComponent(weddingId)}/people') as Map<String, dynamic>;
    return WeddingPeople(
      (json['members'] as List? ?? const [])
          .map((m) => WeddingMember.fromJson(Map<String, dynamic>.from(m as Map)))
          .whereType<WeddingMember>()
          .toList(),
      (json['invites'] as List? ?? const [])
          .map((i) => WeddingInvite.fromJson(Map<String, dynamic>.from(i as Map)))
          .whereType<WeddingInvite>()
          .toList(),
    );
  }

  Future<WeddingInvite> invite(String weddingId,
      {required WeddingRole role, String name = '', String vendorCategory = ''}) async {
    final json = await _send('POST', '/${Uri.encodeComponent(weddingId)}/invites', {
      'role': role.wire,
      'name': name,
      'vendorCategory': vendorCategory,
    }) as Map<String, dynamic>;
    return WeddingInvite.fromJson(Map<String, dynamic>.from(json['invite'] as Map))!;
  }

  Future<void> revokeInvite(String weddingId, String code) =>
      _send('POST', '/${Uri.encodeComponent(weddingId)}/invites/${Uri.encodeComponent(code)}/revoke');

  Future<void> changeRole(String weddingId, String uid, WeddingRole role, {String vendorCategory = ''}) =>
      _send('POST', '/${Uri.encodeComponent(weddingId)}/members/${Uri.encodeComponent(uid)}/role',
          {'role': role.wire, 'vendorCategory': vendorCategory});

  Future<void> remove(String weddingId, String uid) =>
      _send('POST', '/${Uri.encodeComponent(weddingId)}/members/${Uri.encodeComponent(uid)}/remove');
}

class MembersException implements Exception {
  final String message;
  final int? status;
  const MembersException(this.message, {this.status});

  @override
  String toString() => message;
}
