// The app's name search asks the backend (GET /api/codes/search), which
// matches the couple's names and month for the app and the website alike
// (backend/lib/codes.js).
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:flutter_template/screens/find_wedding_screen.dart';
import 'package:flutter_template/services/code_service.dart';

void main() {
  test('sends the names and month, returns the list to pick from', () async {
    late Uri asked;
    final client = MockClient((req) async {
      asked = req.url;
      return http.Response(
        jsonEncode({
          'results': [
            {'code': 'priya-and-arjun', 'coupleName': 'Priya Shah & Arjun Rao', 'weddingDate': '2027-06-12', 'location': 'Napa'},
            {'code': '', 'coupleName': 'No code, skipped'},
          ],
          'tooBroad': true,
        }),
        200,
      );
    });
    final found = await CodeService(client: client).search(bride: 'Priya', groom: '', year: 2027, month: 6);
    expect(asked.path, '/api/codes/search');
    expect(asked.queryParameters, {'bride': 'Priya', 'groom': '', 'year': '2027', 'month': '06'});
    expect(found.results.map((r) => r.code), ['priya-and-arjun']);
    expect(found.results.first.coupleName, 'Priya Shah & Arjun Rao');
    expect(found.results.first.location, 'Napa');
    expect(found.tooBroad, isTrue);
  });

  test('an older backend without the search counts as unavailable, so the app falls back', () async {
    final client = MockClient((_) async => http.Response('Not found', 404));
    expect(
      CodeService(client: client).search(bride: 'Ann Lee', groom: 'Ben Cho', year: 2027, month: 6),
      throwsA(isA<CodeLookupException>()),
    );
  });

  test('the fallback code is the one older weddings got from both full names', () {
    // Same as web/src/lib/generateSlug.ts and legacyNameCode in backend/lib/codes.js.
    expect(slugFromNames(' Ann Lee ', 'Ben  Cho', 2027, 6), 'ann-lee-ben-cho-2027-06');
  });
}
