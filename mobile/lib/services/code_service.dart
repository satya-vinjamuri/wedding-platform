import 'dart:convert';

import 'package:http/http.dart' as http;

import 'members_service.dart' show backendBaseUrl;

/// What a typed code opens, as the backend reads it (GET /api/codes/:code,
/// backend/routes/codes.js). The rules for wedding codes and invitation
/// codes live only in backend/lib/codes.js, shared with the website, so the
/// app accepts exactly the codes the website lets couples choose.
class CodeMatch {
  /// 'wedding': a published wedding; open it with [code].
  /// 'invite': an invitation code; sign in and use Join a wedding.
  final String kind;

  /// The wedding's code as saved (websiteSlug), or the invitation code.
  final String code;
  final String coupleName;

  const CodeMatch({required this.kind, required this.code, this.coupleName = ''});

  bool get isWedding => kind == 'wedding';
  bool get isInvite => kind == 'invite';
}

/// The backend couldn't be reached or answered with an error.
class CodeLookupException implements Exception {
  final String message;
  const CodeLookupException(this.message);
  @override
  String toString() => message;
}

class CodeService {
  CodeService({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  /// Looks up what [typed] opens, exactly as typed. Null when it opens
  /// nothing. Throws [CodeLookupException] if the backend can't answer.
  Future<CodeMatch?> resolve(String typed) async {
    if (typed.trim().isEmpty) return null;
    final uri = Uri.parse('$backendBaseUrl/api/codes/${Uri.encodeComponent(typed)}');
    http.Response res;
    try {
      res = await _client.get(uri).timeout(const Duration(seconds: 60));
    } catch (_) {
      throw const CodeLookupException("Couldn't reach WedDesigner. Check your connection and try again.");
    }
    if (res.statusCode == 404) return null;
    if (res.statusCode != 200) throw const CodeLookupException('Something went wrong. Please try again.');
    try {
      final json = Map<String, dynamic>.from(jsonDecode(res.body) as Map);
      return CodeMatch(
        kind: json['kind'] as String? ?? '',
        code: json['code'] as String? ?? '',
        coupleName: json['coupleName'] as String? ?? '',
      );
    } catch (_) {
      throw const CodeLookupException('Something went wrong. Please try again.');
    }
  }
}
