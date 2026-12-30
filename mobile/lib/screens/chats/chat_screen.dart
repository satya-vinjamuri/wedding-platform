import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../services/chat_service.dart';
import 'chat_list_screen.dart' show shortTime;

/// One chat, live: messages arrive as they're sent.
class ChatScreen extends StatefulWidget {
  final WeddingMembership membership;
  final ChatSummary chat;
  final ChatService service;
  const ChatScreen({super.key, required this.membership, required this.chat, required this.service});

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _text = TextEditingController();
  bool _sending = false;
  late final Stream<List<ChatMessage>> _messages =
      widget.service.messages(widget.membership.weddingId, widget.chat.id);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send(String uid) async {
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await widget.service.send(
        weddingId: widget.membership.weddingId,
        chatId: widget.chat.id,
        uid: uid,
        senderName: widget.membership.displayName,
        text: text,
      );
      _text.clear();
    } catch (e) {
      messenger.showSnackBar(SnackBar(
        content: Text(e is ArgumentError ? '${e.message}' : "Couldn't send. Check your connection and try again."),
      ));
    }
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final uid = context.read<AccountProvider>().uid ?? '';
    final m = widget.membership;
    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
        title: Text(widget.chat.titleFor(m.role, m.coupleName),
            style: GoogleFonts.playfairDisplay(color: Colors.white, fontWeight: FontWeight.bold)),
      ),
      body: SafeArea(
        child: Column(children: [
          Expanded(
            child: StreamBuilder<List<ChatMessage>>(
              stream: _messages,
              builder: (context, snap) {
                if (snap.hasError) {
                  return const Center(child: Text("You can't see this chat any more."));
                }
                if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                final messages = snap.data!;
                if (messages.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(
                        widget.chat.isParty
                            ? 'Say hello to the couple and the wedding party. Vendors and guests don\'t see this chat.'
                            : 'Only the couple and this vendor see this chat.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Colors.grey[600]),
                      ),
                    ),
                  );
                }
                // Newest at the bottom, scrolled there.
                return ListView.builder(
                  reverse: true,
                  padding: const EdgeInsets.all(12),
                  itemCount: messages.length,
                  itemBuilder: (context, i) {
                    final msg = messages[messages.length - 1 - i];
                    final previous = i + 1 < messages.length ? messages[messages.length - 2 - i] : null;
                    final mine = msg.senderUid == uid;
                    final showName = !mine && previous?.senderUid != msg.senderUid;
                    return MessageBubble(message: msg, mine: mine, showName: showName);
                  },
                );
              },
            ),
          ),
          const Divider(height: 1),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _text,
                  minLines: 1,
                  maxLines: 5,
                  maxLength: ChatService.maxLength,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    hintText: 'Message',
                    counterText: '',
                    border: OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Send',
                icon: _sending
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.send),
                onPressed: () => _send(uid),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}

class MessageBubble extends StatelessWidget {
  final ChatMessage message;
  final bool mine;
  final bool showName;
  const MessageBubble({super.key, required this.message, required this.mine, this.showName = false});

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
        child: Container(
          margin: EdgeInsets.only(top: showName ? 10 : 3, bottom: 3),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: mine ? Colors.black : Colors.white,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (showName)
              Text(message.senderName,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF8A5A6A))),
            Text(message.text, style: TextStyle(color: mine ? Colors.white : Colors.black87, fontSize: 15)),
            if (message.createdAt != null)
              Text(shortTime(message.createdAt!),
                  style: TextStyle(fontSize: 10, color: mine ? Colors.white60 : Colors.grey[600])),
          ]),
        ),
      ),
    );
  }
}
