import 'dart:convert';

import 'package:http/http.dart' as http;

import 'members_service.dart' show backendBaseUrl;

/// One invitation that matches a guest's name search.
class InvitationMatch {
  final String id;
  final String name;
  final List<String> people;
  const InvitationMatch({required this.id, required this.name, required this.people});

  factory InvitationMatch.fromJson(Map<String, dynamic> j) => InvitationMatch(
        id: '${j['id'] ?? ''}',
        name: '${j['name'] ?? ''}',
        people: [for (final p in (j['people'] as List? ?? const [])) '$p'],
      );

  /// "Jordan Rivera & Sam Rivera", or the invitation name.
  String get label => people.isNotEmpty ? people.join(' & ') : name;
}

/// An event on a guest's invitation, with the household's reply.
class InvitedEvent {
  final String id;
  final String name;
  final String date;
  final String startTime;
  final String location;
  final String dressCode;
  final String? response; // 'yes' | 'no' | null

  const InvitedEvent({
    required this.id,
    required this.name,
    this.date = '',
    this.startTime = '',
    this.location = '',
    this.dressCode = '',
    this.response,
  });

  factory InvitedEvent.fromJson(Map<String, dynamic> j) {
    final r = j['response'];
    return InvitedEvent(
      id: '${j['id'] ?? ''}',
      name: '${j['name'] ?? 'Event'}',
      date: '${j['date'] ?? ''}',
      startTime: '${j['startTime'] ?? ''}',
      location: '${j['location'] ?? ''}',
      dressCode: '${j['dressCode'] ?? ''}',
      response: r == 'yes' || r == 'no' ? r as String : null,
    );
  }
}

/// A guest's invitation as the backend shows it (routes/rsvp.js,
/// publicInvitation): no phone or email.
class Invitation {
  final String id;
  final String name;
  final List<String> people;
  final List<InvitedEvent> events;
  final int guestsAttending;
  final bool smsOptIn;
  final String rsvpStatus; // pending | confirmed | declined
  final String deadline; // YYYY-MM-DD or ''
  final bool locked;

  const Invitation({
    required this.id,
    required this.name,
    required this.people,
    required this.events,
    this.guestsAttending = 0,
    this.smsOptIn = false,
    this.rsvpStatus = 'pending',
    this.deadline = '',
    this.locked = false,
  });

  factory Invitation.fromJson(Map<String, dynamic> j) => Invitation(
        id: '${j['id'] ?? ''}',
        name: '${j['name'] ?? ''}',
        people: [
          for (final p in (j['people'] as List? ?? const []))
            if (p is Map && '${p['name'] ?? ''}'.trim().isNotEmpty) '${p['name']}'.trim(),
        ],
        events: [
          for (final e in (j['events'] as List? ?? const []))
            if (e is Map) InvitedEvent.fromJson(Map<String, dynamic>.from(e)),
        ],
        guestsAttending: (j['guestsAttending'] as num?)?.toInt() ?? 0,
        smsOptIn: j['smsOptIn'] == true,
        rsvpStatus: '${j['rsvpStatus'] ?? 'pending'}',
        deadline: '${j['deadline'] ?? ''}',
        locked: j['locked'] == true,
      );

  /// Seats on the invitation (named people and plus-ones), at least one.
  int get seats => people.isEmpty ? 1 : people.length;

  bool get replied => rsvpStatus == 'confirmed' || rsvpStatus == 'declined';
}

class RsvpException implements Exception {
  final String message;
  const RsvpException(this.message);
  @override
  String toString() => message;
}

/// The guest RSVP routes in backend/routes/rsvp.js, by the wedding's fixed
/// id (the same ones the website uses), so it works whether the wedding was
/// opened by its code or from someone's weddings.
class RsvpService {
  RsvpService({http.Client? client, String? baseUrl})
      : _client = client ?? http.Client(),
        _base = '${baseUrl ?? backendBaseUrl}/api/rsvp/w';

  final http.Client _client;
  final String _base;

  static const _timeout = Duration(seconds: 20);

  /// Invitations with someone of [name] on them.
  Future<List<InvitationMatch>> find(String weddingId, String name) async {
    final uri = Uri.parse('$_base/${Uri.encodeComponent(weddingId)}/find').replace(queryParameters: {'name': name.trim()});
    final data = await _send(() => _client.get(uri));
    return [
      for (final m in (data['matches'] as List? ?? const []))
        if (m is Map) InvitationMatch.fromJson(Map<String, dynamic>.from(m)),
    ];
  }

  Future<Invitation> invitation(String weddingId, String guestId) async {
    final uri = Uri.parse('$_base/${Uri.encodeComponent(weddingId)}/invitation/${Uri.encodeComponent(guestId)}');
    return Invitation.fromJson(await _send(() => _client.get(uri)));
  }

  /// One reply per event for the household, and how many are coming.
  Future<Invitation> submit(
    String weddingId, {
    required String guestId,
    required Map<String, String> replies,
    required int guestsAttending,
    required bool smsOptIn,
  }) async {
    final uri = Uri.parse('$_base/${Uri.encodeComponent(weddingId)}/submit');
    final body = jsonEncode({
      'guestId': guestId,
      'eventResponses': replies,
      'guestsAttending': guestsAttending,
      'smsOptIn': smsOptIn,
    });
    return Invitation.fromJson(
      await _send(() => _client.post(uri, headers: {'Content-Type': 'application/json'}, body: body)),
    );
  }

  Future<Map<String, dynamic>> _send(Future<http.Response> Function() request) async {
    http.Response res;
    try {
      res = await request().timeout(_timeout);
    } catch (_) {
      throw const RsvpException("We couldn't reach the RSVP service. Check your connection and try again.");
    }
    Map<String, dynamic> data = const {};
    try {
      final decoded = jsonDecode(res.body);
      if (decoded is Map) data = Map<String, dynamic>.from(decoded);
    } catch (_) {}
    if (res.statusCode >= 200 && res.statusCode < 300) return data;
    final error = data['error'];
    throw RsvpException(error is String && error.isNotEmpty ? error : 'Something went wrong. Please try again.');
  }
}
