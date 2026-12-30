import 'package:uuid/uuid.dart';

/// Represents a single event on the wedding itinerary.
/// Maps to entries inside weddingEvents[], brideEvents[], groomEvents[] in Firestore.
///
/// Field names match the web designer's `EventDetails` type exactly
/// (src/types/FormState.ts) so events created on either platform render
/// correctly on the other.
class WeddingEvent {
  final String id;
  final String name;
  final String date;
  final String startTime;
  final String endTime;
  final String location;
  final String dressCode;

  /// The exact place, when the location was picked from Google Places on the
  /// website: placeId, name, address, lat, lng. Kept as-is so saving an event
  /// in the app doesn't erase it.
  final Map<String, dynamic>? place;

  const WeddingEvent({
    required this.id,
    required this.name,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.location,
    required this.dressCode,
    this.place,
  });

  factory WeddingEvent.empty() => WeddingEvent(
        id: const Uuid().v4(),
        name: '',
        date: '',
        startTime: '',
        endTime: '',
        location: '',
        dressCode: '',
      );

  factory WeddingEvent.fromMap(Map<String, dynamic> map) {
    return WeddingEvent(
      id: map['id'] as String? ?? const Uuid().v4(),
      name: map['name'] as String? ?? '',
      date: map['date'] as String? ?? '',
      startTime: map['startTime'] as String? ?? '',
      endTime: map['endTime'] as String? ?? '',
      location: map['location'] as String? ?? '',
      dressCode: map['dressCode'] as String? ?? '',
      place: map['place'] is Map ? Map<String, dynamic>.from(map['place'] as Map) : null,
    );
  }

  Map<String, dynamic> toMap() => {
        'id': id,
        'name': name,
        'date': date,
        'startTime': startTime,
        'endTime': endTime,
        'location': location,
        'dressCode': dressCode,
        if (place != null) 'place': place,
      };

  /// Display-friendly time range, e.g. "4:00 PM – 6:00 PM" or just one side
  /// if only one is set.
  String get timeRangeLabel {
    if (startTime.isEmpty && endTime.isEmpty) return '';
    if (startTime.isNotEmpty && endTime.isNotEmpty) return '$startTime – $endTime';
    return startTime.isNotEmpty ? startTime : endTime;
  }

  WeddingEvent copyWith({
    String? name,
    String? date,
    String? startTime,
    String? endTime,
    String? location,
    String? dressCode,
  }) {
    return WeddingEvent(
      id: id,
      name: name ?? this.name,
      date: date ?? this.date,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      location: location ?? this.location,
      dressCode: dressCode ?? this.dressCode,
      // A different location text no longer matches the saved place.
      place: location == null || location == this.location ? place : null,
    );
  }
}
