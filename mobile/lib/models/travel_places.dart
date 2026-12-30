// Places picked for Travel venues and hotels, as the website saves them.
//
// Each venue or hotel stays one text entry (venueDetails / hotelDetails). A
// picked place is written into the text as its first lines (name, then
// address), followed by the couple's notes, and saved in a matching list
// (venuePlaces / hotelPlaces) as {placeId, name, address, lat, lng}.
//
// A place belongs to an entry only while the entry's first line is the
// place's name, so reordering, dropping empty entries or renaming an entry
// never shows the wrong place. web/src/lib/travelPlaces.ts does the same.

typedef TravelPlace = Map<String, dynamic>;

String _firstLine(String text) => text.split('\n').first.trim();

bool _isPlace(Object? p) => p is Map && p['name'] is String && p['placeId'] is String;

/// Reads a saved places list, keeping only well-formed places (null elsewhere).
List<TravelPlace?> parseTravelPlaces(Object? raw) {
  if (raw is! List) return const [];
  return [for (final p in raw) _isPlace(p) ? Map<String, dynamic>.from(p as Map) : null];
}

/// The saved place for this entry, if its first line is still that place's name.
TravelPlace? travelPlaceFor(String text, List<TravelPlace?> places) {
  final name = _firstLine(text);
  if (name.isEmpty) return null;
  for (final p in places) {
    if (p != null && (p['name'] as String).trim() == name) return p;
  }
  return null;
}

/// Places lined up with [entries], one per entry (null where none).
List<TravelPlace?> alignTravelPlaces(List<String> entries, List<TravelPlace?> places) =>
    [for (final e in entries) travelPlaceFor(e, places)];

/// A Google Maps link for the place, opening that exact place.
Uri travelPlaceMapsUri(TravelPlace place) {
  final name = place['name'] as String;
  final address = place['address'] as String? ?? '';
  // Same label as the website's placeLabel().
  final label = name.isEmpty || address.startsWith(name)
      ? (address.isEmpty ? name : address)
      : (address.isEmpty ? name : '$name, $address');
  return Uri.https('www.google.com', '/maps/search/', {
    'api': '1',
    'query': label,
    'query_place_id': place['placeId'] as String,
  });
}
