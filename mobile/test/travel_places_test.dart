import 'package:flutter_template/models/travel_places.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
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
