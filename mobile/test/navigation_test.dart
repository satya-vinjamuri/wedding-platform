// Moving around a wedding: tabs that don't stack, back that always works,
// RSVP with real content, and opening another wedding while signed in.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:flutter_template/common/layout/wedding_shell.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';
import 'package:flutter_template/rsvpForm.dart';
import 'package:flutter_template/services/auth_service.dart';
import 'package:flutter_template/services/rsvp_service.dart';
import 'package:flutter_template/services/wedding_data_service.dart';
import 'package:flutter_template/theme/wedding_theme.dart';

class _FakeWeddings implements WeddingDataService {
  _FakeWeddings({this.bySlug = const {}, this.byId = const {}});
  final Map<String, WeddingConfig> bySlug;
  final Map<String, WeddingConfig> byId;
  @override
  Future<WeddingConfig?> fetchBySlug(String slug) async => bySlug[slug];
  @override
  String? idForSlug(String slug) => bySlug.containsKey(slug) ? 'id-of-$slug' : null;
  @override
  Future<WeddingConfig?> fetchByOwnerUid(String uid) async => byId[uid];
  @override
  void clearCache() {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeAuth implements AuthService {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final _wedding = WeddingConfig.blank().copyWith(
  websiteSlug: 'avery-and-jordan',
  brideName: 'Avery',
  groomName: 'Jordan',
  enableStory: true,
  enableRSVP: true,
  enableItinerary: true,
);

Future<WeddingConfigProvider> _loaded() async {
  final p = WeddingConfigProvider(service: _FakeWeddings(bySlug: {'avery-and-jordan': _wedding}), authService: _FakeAuth());
  await p.loadWedding('avery-and-jordan');
  return p;
}

Widget _app(WeddingConfigProvider provider, Widget child) => ChangeNotifierProvider.value(
      value: provider,
      child: MaterialApp(theme: WeddingTheme.buildFrom(_wedding), home: child),
    );

Finder _tab(String id) => find.byKey(ValueKey('tab-$id'));

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('wedding tabs', () {
    testWidgets('tabs switch in place, and the tab bar never goes away', (tester) async {
      var exits = 0;
      await tester.pumpWidget(_app(await _loaded(), WeddingShell(membership: null, signedIn: false, onExit: () => exits++, exitLabel: 'Find a different wedding')));
      await tester.pumpAndSettle();

      expect(find.text("WE'RE GETTING MARRIED"), findsOneWidget);
      for (final id in ['home', 'Schedule', 'RSVP', 'more']) {
        expect(_tab(id), findsOneWidget);
      }

      await tester.tap(_tab('RSVP'));
      await tester.pumpAndSettle();
      expect(find.text('Find your invitation'), findsOneWidget, reason: 'RSVP shows real content');
      expect(_tab('home'), findsOneWidget, reason: 'tab bar still there on RSVP');
      // No back arrow on a tab's first page: nothing is stacked under it.
      expect(find.byType(BackButton), findsNothing);

      await tester.tap(_tab('home'));
      await tester.pumpAndSettle();
      expect(find.text("WE'RE GETTING MARRIED"), findsOneWidget);

      // Home's RSVP button opens the RSVP tab, rather than a page on top.
      await tester.ensureVisible(find.byKey(const ValueKey('home-rsvp')));
      await tester.tap(find.byKey(const ValueKey('home-rsvp')));
      await tester.pumpAndSettle();
      expect(find.text('Find your invitation'), findsOneWidget);
      expect(_tab('more'), findsOneWidget);

      // The way out is under More.
      await tester.tap(_tab('more'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('more-exit')));
      expect(exits, 1);
    });

    testWidgets('pages opened from More go back to More, and keep their place across tabs', (tester) async {
      await tester.pumpWidget(_app(await _loaded(), WeddingShell(membership: null, signedIn: false, onExit: () {}, exitLabel: 'Find a different wedding')));
      await tester.pumpAndSettle();

      await tester.tap(_tab('more'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('more-Our story')));
      await tester.pumpAndSettle();
      expect(find.byType(BackButton), findsOneWidget);
      expect(_tab('home'), findsOneWidget, reason: 'tab bar stays on deeper pages');

      // Another tab and back again: still on Our story.
      await tester.tap(_tab('Schedule'));
      await tester.pumpAndSettle();
      await tester.tap(_tab('more'));
      await tester.pumpAndSettle();
      expect(find.byType(BackButton), findsOneWidget);

      // Back goes to More's list.
      await tester.tap(find.byType(BackButton));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('more-exit')), findsOneWidget);
      expect(find.byType(BackButton), findsNothing);

      // Tapping the open tab again also returns to its first page.
      await tester.tap(find.byKey(const ValueKey('more-Our story')));
      await tester.pumpAndSettle();
      await tester.tap(_tab('more'));
      await tester.pumpAndSettle();
      expect(find.byType(BackButton), findsNothing);
    });

    testWidgets("the phone's back steps back in the tab, then to Home", (tester) async {
      await tester.pumpWidget(_app(await _loaded(), WeddingShell(membership: null, signedIn: false, onExit: () {}, exitLabel: 'Find a different wedding')));
      await tester.pumpAndSettle();

      await tester.tap(_tab('more'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('more-Our story')));
      await tester.pumpAndSettle();

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('more-exit')), findsOneWidget, reason: 'back to More');

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text("WE'RE GETTING MARRIED"), findsOneWidget, reason: 'then to Home');
    });

    testWidgets('signed in, Home has the way back to their weddings', (tester) async {
      var exits = 0;
      await tester.pumpWidget(_app(await _loaded(), WeddingShell(membership: null, signedIn: true, onExit: () => exits++, exitLabel: 'Your weddings')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('home-exit')));
      expect(exits, 1);
    });
  });

  group('opening another wedding while signed in', () {
    test("a wedding opened by its code doesn't inherit the couple's builder access", () async {
      final p = WeddingConfigProvider(
        service: _FakeWeddings(bySlug: {'avery-and-jordan': _wedding}, byId: {'my-uid': WeddingConfig.blank().copyWith(brideName: 'Me')}),
        authService: _FakeAuth(),
      );
      await p.loadForMember('my-uid', isOwner: true);
      expect(p.isOwnerMode, isTrue);
      expect(p.weddingId, 'my-uid');

      // Back to their weddings, then look up someone else's.
      p.unloadMemberWedding();
      await p.loadWedding('avery-and-jordan');
      expect(p.isOwnerMode, isFalse);
      expect(p.isMemberSession, isFalse);
      expect(p.ownerUid, isNull);
      expect(p.isViewingByCode, isTrue);
      expect(p.weddingId, 'id-of-avery-and-jordan');
      expect(p.config!.brideName, 'Avery');

      // Closing it returns to their weddings without signing them out.
      await p.closeViewedWedding();
      expect(p.isViewingByCode, isFalse);
      expect(p.config, isNull);
    });
  });

  group('RSVP', () {
    testWidgets('find the invitation, reply, and see it confirmed', (tester) async {
      tester.view.physicalSize = const Size(800, 2000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final calls = <String>[];
      final client = MockClient((req) async {
        calls.add('${req.method} ${req.url.path}');
        Map<String, dynamic> invitation({String? reply}) => {
              'id': 'g1',
              'name': 'The Riveras',
              'people': [
                {'id': 'p1', 'name': 'Sam Rivera'},
                {'id': 'p2', 'name': 'Alex Rivera'},
              ],
              'events': [
                {'id': 'e1', 'name': 'Ceremony', 'date': '2027-06-12', 'startTime': '4:00 PM', 'location': 'The Barn', 'response': reply},
              ],
              'rsvpStatus': reply == null ? 'pending' : 'confirmed',
              'guestsAttending': reply == null ? 0 : 2,
              'deadline': '2027-05-01',
              'locked': false,
            };
        if (req.url.path.endsWith('/find')) {
          expect(req.url.queryParameters['name'], 'Sam Rivera');
          return http.Response(jsonEncode({'matches': [{'id': 'g1', 'name': 'The Riveras', 'people': ['Sam Rivera', 'Alex Rivera']}]}), 200);
        }
        if (req.url.path.endsWith('/invitation/g1')) return http.Response(jsonEncode(invitation()), 200);
        if (req.url.path.endsWith('/submit')) {
          final body = jsonDecode(req.body);
          expect(body['eventResponses'], {'e1': 'yes'});
          expect(body['guestsAttending'], 2);
          return http.Response(jsonEncode(invitation(reply: 'yes')), 200);
        }
        return http.Response('{}', 404);
      });

      await tester.pumpWidget(_app(await _loaded(), RSVPFormScreen(service: RsvpService(client: client, baseUrl: 'https://test'))));
      await tester.pumpAndSettle();
      expect(find.text('Please reply by May 1, 2027'), findsNothing); // only once the invitation says so

      await tester.enterText(find.byKey(const ValueKey('rsvp-name')), 'Sam Rivera');
      await tester.tap(find.byKey(const ValueKey('rsvp-find')));
      await tester.pumpAndSettle();
      expect(find.text('The Riveras'), findsOneWidget);
      expect(find.text('Ceremony'), findsOneWidget);
      expect(find.text('June 12, 2027 · 4:00 PM · The Barn'), findsOneWidget);
      expect(find.text('Please reply by May 1, 2027'), findsOneWidget);
      expect(find.byType(BackButton), findsNothing);
      expect(find.byTooltip('Back'), findsOneWidget, reason: 'back steps out of the invitation');

      await tester.tap(find.byKey(const ValueKey('rsvp-e1-yes')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('1'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('2').last);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const ValueKey('rsvp-submit')));
      await tester.tap(find.byKey(const ValueKey('rsvp-submit')));
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey('rsvp-done')), findsOneWidget);
      expect(find.text('Ceremony: attending'), findsOneWidget);
      expect(calls, ['GET /api/rsvp/w/id-of-avery-and-jordan/find', 'GET /api/rsvp/w/id-of-avery-and-jordan/invitation/g1', 'POST /api/rsvp/w/id-of-avery-and-jordan/submit']);
    });

    testWidgets('a name that is not on the list says so', (tester) async {
      final client = MockClient((_) async => http.Response(jsonEncode({'error': "We couldn't find an invitation under that name."}), 404));
      await tester.pumpWidget(_app(await _loaded(), RSVPFormScreen(service: RsvpService(client: client, baseUrl: 'https://test'))));
      await tester.enterText(find.byKey(const ValueKey('rsvp-name')), 'Nobody Here');
      await tester.tap(find.byKey(const ValueKey('rsvp-find')));
      await tester.pumpAndSettle();
      expect(find.text("We couldn't find an invitation under that name."), findsOneWidget);
    });

    test('dates read like the website', () {
      expect(rsvpDate('2027-06-12'), 'June 12, 2027');
      expect(rsvpDate('next spring'), 'next spring');
    });
  });
}
