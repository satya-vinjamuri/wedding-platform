import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../services/chat_service.dart';
import 'chat_screen.dart';

/// The chats this person can open in the selected wedding: the couple see
/// the wedding-party group and every vendor thread; the wedding party the
/// group; a vendor their own thread with the couple.
class ChatListScreen extends StatelessWidget {
  final WeddingMembership membership;
  final ChatService? service;
  const ChatListScreen({super.key, required this.membership, this.service});

  @override
  Widget build(BuildContext context) {
    final uid = context.read<AccountProvider>().uid ?? '';
    final chats = service ?? ChatService();

    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
        title: Text('Chats', style: GoogleFonts.playfairDisplay(color: Colors.white, fontWeight: FontWeight.bold)),
      ),
      body: StreamBuilder<List<ChatSummary>>(
        stream: chats.chatsFor(membership.weddingId, uid, membership.role),
        builder: (context, snap) {
          if (snap.hasError) {
            return const Center(child: Padding(
              padding: EdgeInsets.all(24),
              child: Text("Couldn't load chats. You may no longer have access to them.", textAlign: TextAlign.center),
            ));
          }
          if (!snap.hasData) return const Center(child: CircularProgressIndicator());
          final list = snap.data!;
          if (list.isEmpty) return const Center(child: Text('No chats yet.'));
          final hasVendors = list.any((c) => !c.isParty);
          return ListView(
            padding: const EdgeInsets.symmetric(vertical: 8),
            children: [
              for (final chat in list)
                ListTile(
                  leading: CircleAvatar(
                    backgroundColor: chat.isParty ? const Color(0xFFDCE8F5) : const Color(0xFFF5EBD6),
                    child: Icon(chat.isParty ? Icons.groups : Icons.storefront, color: Colors.black87),
                  ),
                  title: Text(
                    chat.titleFor(membership.role, membership.coupleName),
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      color: chat.active ? null : Colors.grey,
                    ),
                  ),
                  subtitle: Text(
                    !chat.active
                        ? 'No longer a vendor here'
                        : chat.lastMessageText.isEmpty
                            ? 'No messages yet'
                            : '${chat.lastSenderName}: ${chat.lastMessageText}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: chat.lastMessageAt == null ? null : Text(shortTime(chat.lastMessageAt!),
                      style: TextStyle(fontSize: 12, color: Colors.grey[600])),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(
                    builder: (_) => ChatScreen(membership: membership, chat: chat, service: chats),
                  )),
                ),
              if (membership.role.canManagePeople && !hasVendors)
                Padding(
                  padding: const EdgeInsets.all(24),
                  child: Text(
                    'Vendors you invite from People get their own thread with you here. '
                    "They don't see the wedding-party chat.",
                    style: TextStyle(color: Colors.grey[600]),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

/// "14:05" today, "Mon" this week, "Mar 3" otherwise.
String shortTime(DateTime t, {DateTime? now}) {
  now ??= DateTime.now();
  final local = t.toLocal();
  final today = DateTime(now.year, now.month, now.day);
  final day = DateTime(local.year, local.month, local.day);
  final diff = today.difference(day).inDays;
  if (diff == 0) {
    return '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
  }
  if (diff > 0 && diff < 7) return const ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][local.weekday - 1];
  return '${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][local.month - 1]} ${local.day}';
}
