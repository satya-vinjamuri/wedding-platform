// Checks that the app reads and writes wedding data the way the web
// designer does, and only writes what an editor changed.
import 'package:flutter_test/flutter_test.dart';

import 'package:flutter_template/models/registry_item.dart';
import 'package:flutter_template/models/wedding_event.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/services/wedding_config_writer.dart';

void main() {
  group('WeddingConfigWriter.changedFields', () {
    test('returns only the fields an editor changed', () {
      final before = WeddingConfig.fromMap({'brideName': 'Priya', 'groomName': 'Arjun'});
      final after = before.copyWith(brideName: 'Priya S.');

      final changes = WeddingConfigWriter.changedFields(before.toMap(), after.toMap());

      expect(changes, {'brideName': 'Priya S.'});
    });

    test('does not write app defaults the couple never set', () {
      final before = WeddingConfig.fromMap({'brideName': 'Priya'});
      final changes = WeddingConfigWriter.changedFields(before.toMap(), before.copyWith().toMap());

      expect(changes, isEmpty);
    });

    test('compares nested lists by value', () {
      final before = WeddingConfig.fromMap({
        'faqs': [
          {'question': 'Parking?', 'answer': 'Yes', 'customQuestion': ''},
        ],
      });
      final same = before.copyWith(faqs: [const FaqItem(question: 'Parking?', answer: 'Yes')]);
      final edited = before.copyWith(faqs: [const FaqItem(question: 'Parking?', answer: 'No')]);

      expect(WeddingConfigWriter.changedFields(before.toMap(), same.toMap()), isEmpty);
      expect(WeddingConfigWriter.changedFields(before.toMap(), edited.toMap()).keys, ['faqs']);
    });
  });

  group('FaqItem', () {
    test('keeps the web custom question through a round trip', () {
      final map = {
        'question': FaqItem.customQuestionKey,
        'customQuestion': 'Can we bring our dog?',
        'answer': 'Sadly not',
      };
      final item = FaqItem.fromMap(map);

      expect(item.displayQuestion, 'Can we bring our dog?');
      expect(item.toMap(), map);
    });
  });

  group('family', () {
    test('is read and written back', () {
      final config = WeddingConfig.fromMap({
        'brideSideFamily': [
          {'name': 'Lakshmi', 'description': 'Mother', 'imageUrl': '', 'side': 'bride'},
        ],
      });

      expect(config.hasFamily, isTrue);
      expect(config.toMap()['brideSideFamily'], [
        {'name': 'Lakshmi', 'description': 'Mother', 'imageUrl': '', 'side': 'bride'},
      ]);
    });
  });

  group('event place (Google Places, set on the website)', () {
    final map = {
      'id': 'e1', 'name': 'Ceremony', 'date': '2027-05-01', 'startTime': '16:00', 'endTime': '17:00',
      'location': 'Meadowood, 900 Meadowood Ln, St Helena, CA', 'dressCode': '',
      'place': {'placeId': 'abc', 'name': 'Meadowood', 'address': '900 Meadowood Ln, St Helena, CA', 'lat': 38.52, 'lng': -122.46},
    };

    test('is kept when the app saves the event', () {
      expect(WeddingEvent.fromMap(map).toMap(), map);
      expect(WeddingEvent.fromMap(map).copyWith(name: 'Vows').toMap()['place'], map['place']);
    });

    test('is dropped when the location is changed in the app', () {
      expect(WeddingEvent.fromMap(map).copyWith(location: 'Somewhere else').toMap().containsKey('place'), isFalse);
    });

    test('events without one are written as before', () {
      final plain = Map<String, dynamic>.from(map)..remove('place');
      expect(WeddingEvent.fromMap(plain).toMap(), plain);
    });
  });
}
