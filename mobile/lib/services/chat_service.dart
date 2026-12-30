import 'package:cloud_firestore/cloud_firestore.dart';

import '../models/wedding_role.dart';

/// A chat as the chat list shows it.
class ChatSummary {
  final String id;
  final bool isParty;
  final String vendorUid;
  final String vendorName;
  final String vendorCategory;

  /// False once a vendor has left or changed role: history stays, for the couple.
  final bool active;
  final String lastMessageText;
  final String lastSenderName;
  final DateTime? lastMessageAt;

  const ChatSummary({
    required this.id,
    required this.isParty,
    this.vendorUid = '',
    this.vendorName = '',
    this.vendorCategory = '',
    this.active = true,
    this.lastMessageText = '',
    this.lastSenderName = '',
    this.lastMessageAt,
  });

  factory ChatSummary.fromMap(String id, Map<String, dynamic> d) => ChatSummary(
        id: id,
        isParty: id == ChatIds.party,
        vendorUid: d['vendorUid'] as String? ?? '',
        vendorName: d['vendorName'] as String? ?? '',
        vendorCategory: d['vendorCategory'] as String? ?? '',
        active: d['active'] != false,
        lastMessageText: d['lastMessageText'] as String? ?? '',
        lastSenderName: d['lastSenderName'] as String? ?? '',
        lastMessageAt: (d['lastMessageAt'] as Timestamp?)?.toDate(),
      );

  /// The couple see the vendor's name; the vendor sees the couple's.
  String titleFor(WeddingRole viewer, String coupleName) {
    if (isParty) return 'Couple & wedding party';
    if (viewer == WeddingRole.vendor) return coupleName.isNotEmpty ? coupleName : 'The couple';
    final name = vendorName.isNotEmpty ? vendorName : 'Vendor';
    return vendorCategory.isNotEmpty ? '$name · $vendorCategory' : name;
  }

  /// Party first, then the most recent conversation.
  static int compare(ChatSummary a, ChatSummary b) {
    if (a.isParty != b.isParty) return a.isParty ? -1 : 1;
    if (a.active != b.active) return a.active ? -1 : 1;
    final at = a.lastMessageAt, bt = b.lastMessageAt;
    if (at == null && bt == null) return a.vendorName.compareTo(b.vendorName);
    if (at == null) return 1;
    if (bt == null) return -1;
    return bt.compareTo(at);
  }
}

class ChatMessage {
  final String id;
  final String senderUid;
  final String senderName;
  final String text;

  /// Null for a moment while a just-sent message waits for the server time.
  final DateTime? createdAt;

  const ChatMessage({
    required this.id,
    required this.senderUid,
    required this.senderName,
    required this.text,
    this.createdAt,
  });
}

/// Reads and sends chat messages straight to Firestore, in real time.
/// firestore.rules decide who may see and post in which chat; the backend
/// creates the chats when people join (backend/routes/members.js).
class ChatService {
  ChatService({FirebaseFirestore? firestore}) : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  static const maxLength = 4000;
  static const _pageSize = 200;

  CollectionReference<Map<String, dynamic>> _chats(String weddingId) =>
      _db.collection('weddingApps').doc(weddingId).collection('chats');

  /// The chats this person can open in a wedding.
  Stream<List<ChatSummary>> chatsFor(String weddingId, String uid, WeddingRole role) {
    if (role.canManagePeople) {
      return _chats(weddingId).snapshots().map((s) {
        final list = s.docs.map((d) => ChatSummary.fromMap(d.id, d.data())).toList()
          ..sort(ChatSummary.compare);
        if (!list.any((c) => c.isParty)) list.insert(0, const ChatSummary(id: ChatIds.party, isParty: true));
        return list;
      });
    }
    final String? only = role.canUsePartyChat
        ? ChatIds.party
        : role.hasVendorThread
            ? ChatIds.vendor(uid)
            : null;
    if (only == null) return Stream.value(const []);
    return _chats(weddingId).doc(only).snapshots().map((d) => [ChatSummary.fromMap(only, d.data() ?? const {})]);
  }

  /// The latest messages, oldest first.
  Stream<List<ChatMessage>> messages(String weddingId, String chatId) {
    return _chats(weddingId)
        .doc(chatId)
        .collection('messages')
        .orderBy('createdAt', descending: true)
        .limit(_pageSize)
        .snapshots(includeMetadataChanges: true)
        .map((s) => s.docs.reversed.map((d) {
              final m = d.data();
              return ChatMessage(
                id: d.id,
                senderUid: m['senderUid'] as String? ?? '',
                senderName: m['senderName'] as String? ?? '',
                text: m['text'] as String? ?? '',
                createdAt: (m['createdAt'] as Timestamp?)?.toDate(),
              );
            }).toList());
  }

  /// Sends a message. The sender name must be the person's name in this
  /// wedding (the rules check it).
  Future<void> send({
    required String weddingId,
    required String chatId,
    required String uid,
    required String senderName,
    required String text,
  }) async {
    final body = text.trim();
    if (body.isEmpty) return;
    if (body.length > maxLength) {
      throw ArgumentError('Messages can be up to $maxLength characters.');
    }
    final chat = _chats(weddingId).doc(chatId);
    await chat.collection('messages').add({
      'senderUid': uid,
      'senderName': senderName,
      'text': body,
      'createdAt': FieldValue.serverTimestamp(),
    });
    // The preview in the chat list. Not worth failing the send over.
    try {
      await chat.update({
        'lastMessageText': body.length > 200 ? '${body.substring(0, 197)}...' : body,
        'lastSenderName': senderName,
        'lastSenderUid': uid,
        'lastMessageAt': FieldValue.serverTimestamp(),
      });
    } catch (_) {}
  }
}
