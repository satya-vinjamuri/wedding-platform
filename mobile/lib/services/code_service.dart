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

/// One wedding from a name search: who, when, where, and the code that opens it.
class WeddingSearchResult {
  final String code;
  final String coupleName;
  final String weddingDate; // YYYY-MM-DD, or ''
  final String location; // '' for a password-protected site

  const WeddingSearchResult({required this.code, required this.coupleName, this.weddingDate = '', this.location = ''});

  static WeddingSearchResult? fromJson(Map<String, dynamic> j) {
    final code = j['code'];
    if (code is! String || code.isEmpty) return null;
    return WeddingSearchResult(
      code: code,
      coupleName: j['coupleName'] as String? ?? '',
      weddingDate: j['weddingDate'] as String? ?? '',
      location: j['location'] as String? ?? '',
    );
  }
}

/// A name search's answer: up to 10 weddings, and whether there were more.
class WeddingSearch {
  final List<WeddingSearchResult> results;
  final bool tooBroad;
  const WeddingSearch(this.results, {this.tooBroad = false});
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

  /// Published weddings by the couple's names and wedding month
  /// (GET /api/codes/search). The backend does the matching, the same as for
  /// the website: partial names, any case, either name in either box, and
  /// older name-based codes. Throws [CodeLookupException] if it can't answer.
  Future<WeddingSearch> search({required String bride, required String groom, required int year, required int month}) async {
    final uri = Uri.parse('$backendBaseUrl/api/codes/search').replace(queryParameters: {
      'bride': bride,
      'groom': groom,
      'year': '$year',
      'month': month.toString().padLeft(2, '0'),
    });
    http.Response res;
    try {
      res = await _client.get(uri).timeout(const Duration(seconds: 60));
    } catch (_) {
      throw const CodeLookupException("Couldn't reach WedDesigner. Check your connection and try again.");
    }
    // An older backend without the search answers 404: treat as unavailable.
    if (res.statusCode != 200) throw const CodeLookupException('Search is not available right now.');
    try {
      final json = Map<String, dynamic>.from(jsonDecode(res.body) as Map);
      final results = (json['results'] as List? ?? const [])
          .map((r) => WeddingSearchResult.fromJson(Map<String, dynamic>.from(r as Map)))
          .whereType<WeddingSearchResult>()
          .toList();
      return WeddingSearch(results, tooBroad: json['tooBroad'] == true);
    } catch (_) {
      throw const CodeLookupException('Something went wrong. Please try again.');
    }
  }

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
