import 'package:flutter_template/models/travel_places.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';
import 'package:flutter_template/services/auth_service.dart';
import 'package:flutter_template/services/wedding_data_service.dart';
import 'package:flutter_template/travel.dart';

void main() {
  travelScreenTests();

  final hotel = <String, dynamic>{
    'placeId': 'ChIJhotel',
    'name': 'Napa River Inn',
    'address': '500 Main St, Napa, CA 94559, USA',
    'lat': 38.29,
    'lng': -122.28,
  };

  test('reads picked places saved by the website, matched by name', () {
    final config = WeddingConfig.fromMap({
      'enableTravel': true,
      'hotelDetails': ['Free text hotel\nCall Jo for the rate', 'Napa River Inn\n500 Main St, Napa, CA 94559, USA\nUse code SMITH'],
      'hotelPlaces': [null, hotel],
    });
    expect(config.hasTravel, isTrue);
    expect(travelPlaceFor(config.hotelDetails[0], config.hotelPlaces), isNull);
    expect(travelPlaceFor(config.hotelDetails[1], config.hotelPlaces)?['placeId'], 'ChIJhotel');
  });

  test('older weddings with no places or bad data still load', () {
    final config = WeddingConfig.fromMap({
      'enableTravel': true,
      'venueDetails': ['The Barn'],
      'venuePlaces': ['not a place', {'name': 'no id'}],
    });
    expect(config.venueDetails, ['The Barn']);
    expect(config.venuePlaces, [null, null]);
    expect(WeddingConfig.fromMap({}).hotelPlaces, isEmpty);
  });

  test('a renamed or removed entry loses its place; reordering keeps it', () {
    final places = [hotel];
    expect(alignTravelPlaces(['Other', 'Napa River Inn\nnotes'], places), [null, hotel]);
    expect(alignTravelPlaces(['Renamed Inn\n500 Main St'], places), [null]);
  });

  test('the map link opens the exact place', () {
    final uri = travelPlaceMapsUri(hotel);
    expect(uri.queryParameters['query'], 'Napa River Inn, 500 Main St, Napa, CA 94559, USA');
    expect(uri.queryParameters['query_place_id'], 'ChIJhotel');
  });

  test('places are written back with the travel lists', () {
    final config = WeddingConfig.fromMap({'hotelDetails': ['Napa River Inn'], 'hotelPlaces': [hotel]});
    expect(config.toMap()['hotelPlaces'], [hotel]);
  });

  test('travel is hidden when off or empty', () {
    expect(WeddingConfig.fromMap({'enableTravel': false, 'hotelDetails': ['x']}).hasTravel, isFalse);
    expect(WeddingConfig.fromMap({'enableTravel': true, 'hotelDetails': ['  ']}).hasTravel, isFalse);
  });
}

// What guests see in the app, from the data the website saved in the live test
// (a picked venue with notes, a free-text hotel and a picked hotel).
class _FakeWeddings implements WeddingDataService {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeAuth implements AuthService {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void travelScreenTests() {
  testWidgets('the Travel screen shows each place with a map link, free text as written', (tester) async {
    final provider = WeddingConfigProvider(service: _FakeWeddings(), authService: _FakeAuth());
    provider.applyLocalUpdate(WeddingConfig.fromMap({
      'enableTravel': true,
      'venueDetails': ['Meadowood Napa Valley\n900 Meadowood Ln, St Helena, CA 94574, USA\nValet at the lodge\nShuttle from 4pm'],
      'venuePlaces': [
        {'placeId': 'ChIJFakeMeadowood', 'name': 'Meadowood Napa Valley', 'address': '900 Meadowood Ln, St Helena, CA 94574, USA', 'lat': 38.5216, 'lng': -122.4636},
      ],
      'hotelDetails': [
        'Plain Test Hotel\n1 Main St, Napa\nCall the front desk for our rate',
        'Napa River Inn\n500 Main St, Napa, CA 94559, USA\nUse code SMITH, book by May 1',
      ],
      'hotelPlaces': [
        null,
        {'placeId': 'ChIJFakeNapaRiverInn', 'name': 'Napa River Inn', 'address': '500 Main St, Napa, CA 94559, USA', 'lat': 38.2975, 'lng': -122.2846},
      ],
    }));
    await tester.pumpWidget(ChangeNotifierProvider.value(
      value: provider,
      child: const MaterialApp(home: TravelScreen()),
    ));
    await tester.pump();

    for (final text in [
      'Venues', 'Meadowood Napa Valley', '900 Meadowood Ln, St Helena, CA 94574, USA', 'Valet at the lodge', 'Shuttle from 4pm',
      'Where to stay', 'Plain Test Hotel', '1 Main St, Napa', 'Call the front desk for our rate',
      'Napa River Inn', '500 Main St, Napa, CA 94559, USA', 'Use code SMITH, book by May 1',
    ]) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    // Picked places get a map link; the free-text hotel doesn't.
    expect(find.text('Map & directions'), findsNWidgets(2));
  });
}
