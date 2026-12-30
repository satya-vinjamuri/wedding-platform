// Models the app shares with the website (field names must match), the
// wedding's colours, and the code lookup. No Firebase, no network.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:flutter_template/models/registry_item.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/models/wedding_event.dart';
import 'package:flutter_template/models/wedding_notification.dart';
import 'package:flutter_template/services/code_service.dart';
import 'package:flutter_template/theme/brand.dart';
import 'package:flutter_template/theme/wedding_theme.dart';

void main() {
  group('WeddingNotification', () {
    test('uses the website type names on the wire', () {
      expect(WeddingNotificationType.values.map((t) => t.wireValue), ['WeddingEvents', 'RSVP', 'PlannerOrCoupleUpdates']);
      for (final t in WeddingNotificationType.values) {
        expect(WeddingNotificationType.fromWire(t.wireValue), t);
      }
      expect(WeddingNotificationType.fromWire('Unknown'), WeddingNotificationType.weddingEvents);
      expect(WeddingNotificationType.fromWire(null), WeddingNotificationType.weddingEvents);
    });

    test('round-trips, and leaves out a missing event link', () {
      final map = {'id': 'n1', 'title': 'Hi', 'message': 'Soon', 'date': '2027-06-11', 'type': 'RSVP', 'relatedEventId': 'e1'};
      expect(WeddingNotification.fromMap(map).toMap(), map);
      final bare = WeddingNotification.fromMap({'title': 'x'}).toMap();
      expect(bare.containsKey('relatedEventId'), isFalse);
      expect(bare['id'], isNotEmpty);
    });
  });

  group('WeddingEvent', () {
    test('time range reads naturally with one or both times', () {
      WeddingEvent e(String s, String t) => WeddingEvent.empty().copyWith(startTime: s, endTime: t);
      expect(e('4:00 PM', '6:00 PM').timeRangeLabel, '4:00 PM – 6:00 PM');
      expect(e('4:00 PM', '').timeRangeLabel, '4:00 PM');
      expect(e('', '6:00 PM').timeRangeLabel, '6:00 PM');
      expect(e('', '').timeRangeLabel, '');
    });

    test('reads the website fields and gives older events an id', () {
      final e = WeddingEvent.fromMap({'name': 'Ceremony', 'date': '2027-06-12', 'dressCode': 'Black tie'});
      expect(e.id, isNotEmpty);
      expect(e.toMap()..remove('id'),
          {'name': 'Ceremony', 'date': '2027-06-12', 'startTime': '', 'endTime': '', 'location': '', 'dressCode': 'Black tie'});
    });
  });

  group('registry links, FAQs and contacts', () {
    test('round-trip with the website field names', () {
      expect(RegistryItem.fromMap({'label': 'Zola', 'url': 'https://zola.com'}).toMap(), {'label': 'Zola', 'url': 'https://zola.com'});
      expect(ContactInfo.fromMap({'name': 'Pat'}).toMap(), {'name': 'Pat', 'email': '', 'phone': ''});
      expect(const FaqItem(question: 'Parking?', answer: 'Yes').displayQuestion, 'Parking?');
      expect(const FaqItem(question: FaqItem.customQuestionKey, answer: '', customQuestion: 'Kids?').displayQuestion, 'Kids?');
    });
  });

  group('wedding colours', () {
    test('contrast is measured as on the website', () {
      expect(WeddingTheme.contrast(Colors.black, Colors.white), closeTo(21, 0.01));
      expect(WeddingTheme.luminance(Colors.white), closeTo(1, 0.001));
    });

    test('never unreadable: low-contrast text falls back to dark or white', () {
      SiteStyle style(String bg, String ink) =>
          WeddingTheme.styleFor(WeddingConfig.blank().copyWith(selectedColor: bg, selectedFontColor: ink));
      final light = style('#FFFFFF', '#FEFEFE');
      expect([light.ink, light.dark], [Brand.ink, false]);
      final dark = style('#101010', '#111111');
      expect([dark.ink, dark.dark], [Colors.white, true]);
      final kept = style('#FFFFFF', '#5F0F40');
      expect(kept.ink, const Color(0xFF5F0F40));
      final fallback = style('nonsense', '');
      expect([fallback.bg, fallback.ink], [WeddingTheme.defaultBg, WeddingTheme.defaultInk]);
    });
  });

  group('CodeService', () {
    CodeService service(http.Response Function(http.Request) answer, [List<Uri>? asked]) =>
        CodeService(client: MockClient((req) async {
          asked?.add(req.url);
          return answer(req);
        }));

    test('a wedding code, sent exactly as typed', () async {
      final asked = <Uri>[];
      final match = await service(
          (_) => http.Response(jsonEncode({'kind': 'wedding', 'code': 'ann-and-ben', 'coupleName': 'Ann & Ben'}), 200), asked)
          .resolve('Ann and Ben');
      expect(match!.isWedding, isTrue);
      expect([match.code, match.coupleName], ['ann-and-ben', 'Ann & Ben']);
      expect(asked.single.path, endsWith('/api/codes/Ann%20and%20Ben'));
    });

    test('an invitation code', () async {
      final match = await service((_) => http.Response(jsonEncode({'kind': 'invite', 'code': 'ABCDEFGH'}), 200)).resolve('abcd-efgh');
      expect(match!.isInvite, isTrue);
    });

    test('nothing found, or nothing typed', () async {
      final asked = <Uri>[];
      final s = service((_) => http.Response('{}', 404), asked);
      expect(await s.resolve('nope'), isNull);
      expect(await s.resolve('   '), isNull);
      expect(asked, hasLength(1), reason: 'blank codes are not sent');
    });

    test('server errors and garbage answers say so', () async {
      expect(service((_) => http.Response('oops', 500)).resolve('x'), throwsA(isA<CodeLookupException>()));
      expect(service((_) => http.Response('not json', 200)).resolve('x'), throwsA(isA<CodeLookupException>()));
      final offline = CodeService(client: MockClient((_) async => throw http.ClientException('offline')));
      await expectLater(offline.resolve('x'), throwsA(predicate((e) => '$e'.contains("Couldn't reach"))));
    });
  });
}
