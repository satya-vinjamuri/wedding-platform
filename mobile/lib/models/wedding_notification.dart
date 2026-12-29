import 'package:uuid/uuid.dart';

/// A push/in-app notification the couple has queued or sent.
/// Maps to entries inside notifications[] in Firestore.
/// Named `WeddingNotification` (not `Notification`) to avoid colliding
/// with Flutter's built-in `Notification` widget class.
enum WeddingNotificationType {
  weddingEvents,
  rsvp,
  plannerOrCoupleUpdates;

  /// Matches the string values the web designer writes/reads
  /// ("WeddingEvents" | "RSVP" | "PlannerOrCoupleUpdates").
  static WeddingNotificationType fromWire(String? value) {
    switch (value) {
      case 'RSVP':
        return WeddingNotificationType.rsvp;
      case 'PlannerOrCoupleUpdates':
        return WeddingNotificationType.plannerOrCoupleUpdates;
      case 'WeddingEvents':
      default:
        return WeddingNotificationType.weddingEvents;
    }
  }

  String get wireValue {
    switch (this) {
      case WeddingNotificationType.rsvp:
        return 'RSVP';
      case WeddingNotificationType.plannerOrCoupleUpdates:
        return 'PlannerOrCoupleUpdates';
      case WeddingNotificationType.weddingEvents:
        return 'WeddingEvents';
    }
  }

  String get label {
    switch (this) {
      case WeddingNotificationType.rsvp:
        return 'RSVP';
      case WeddingNotificationType.plannerOrCoupleUpdates:
        return 'Planner / Couple Update';
      case WeddingNotificationType.weddingEvents:
        return 'Wedding Event';
    }
  }
}

class WeddingNotification {
  final String id;
  final String title;
  final String message;
  final String date;
  final WeddingNotificationType type;
  final String? relatedEventId;

  const WeddingNotification({
    required this.id,
    required this.title,
    required this.message,
    required this.date,
    required this.type,
    this.relatedEventId,
  });

  factory WeddingNotification.empty() => WeddingNotification(
        id: const Uuid().v4(),
        title: '',
        message: '',
        date: DateTime.now().toIso8601String(),
        type: WeddingNotificationType.plannerOrCoupleUpdates,
      );

  factory WeddingNotification.fromMap(Map<String, dynamic> map) {
    return WeddingNotification(
      id: map['id'] as String? ?? const Uuid().v4(),
      title: map['title'] as String? ?? '',
      message: map['message'] as String? ?? '',
      date: map['date'] as String? ?? '',
      type: WeddingNotificationType.fromWire(map['type'] as String?),
      relatedEventId: map['relatedEventId'] as String?,
    );
  }

  Map<String, dynamic> toMap() => {
        'id': id,
        'title': title,
        'message': message,
        'date': date,
        'type': type.wireValue,
        if (relatedEventId != null) 'relatedEventId': relatedEventId,
      };
}
