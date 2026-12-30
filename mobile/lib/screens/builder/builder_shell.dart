import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/auth_service.dart';
import '../../services/wedding_config_writer.dart';
import 'core_info_editor.dart';
import 'theme_editor.dart';
import 'save_the_date_editor.dart';
import 'rsvp_gallery_editor.dart';
import 'our_story_editor.dart';
import 'travel_editor.dart';
import 'wedding_party_editor.dart';
import 'itinerary_editor.dart';
import 'registry_editor.dart';
import 'settings_editor.dart';
import 'notifications_editor.dart';

/// The couple/owner's home screen after logging in — a menu of every
/// section they can build, matching the web designer's step wizard
/// (src/components/mobile/*.tsx). Tapping a row opens that section's
/// editor; edits save straight to Firestore via `WeddingConfigWriter`.
class BuilderShell extends StatelessWidget {
  final WeddingConfig config;
  const BuilderShell({super.key, required this.config});

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<WeddingConfigProvider>();
    final current = provider.config ?? config;
    final uid = provider.ownerUid;

    final sections = <_BuilderSection>[
      _BuilderSection('Core Info', Icons.favorite, current.brideName.isEmpty && current.groomName.isEmpty
          ? 'Names, date, location'
          : current.coupleName, (ctx) => CoreInfoEditor(config: current)),
      _BuilderSection('Theme', Icons.palette, 'Fonts, colors, background', (ctx) => ThemeEditor(config: current)),
      _BuilderSection('Save the Date', Icons.mail, 'Announcement image', (ctx) => SaveTheDateEditor(config: current)),
      _BuilderSection('RSVP & Gallery', Icons.event_available, 'RSVP sheet, photo gallery', (ctx) => RSVPGalleryEditor(config: current)),
      _BuilderSection('Our Story', Icons.book, '${current.storySections.length} section(s)', (ctx) => OurStoryEditor(config: current)),
      _BuilderSection('Itinerary', Icons.calendar_today, '${current.weddingEvents.length + current.brideEvents.length + current.groomEvents.length} event(s)', (ctx) => ItineraryEditor(config: current)),
      _BuilderSection('Wedding Party', Icons.groups, '${current.bridalParty.length + current.groomParty.length} member(s)', (ctx) => WeddingPartyEditor(config: current)),
      _BuilderSection('Travel', Icons.flight, 'Hotels & venue info', (ctx) => TravelEditor(config: current)),
      _BuilderSection('Registry', Icons.card_giftcard, '${current.registries.length} link(s)', (ctx) => RegistryEditor(config: current)),
      _BuilderSection('Settings & FAQs', Icons.settings, '${current.faqs.length} FAQ(s)', (ctx) => SettingsEditor(config: current)),
      _BuilderSection('Notifications', Icons.notifications, 'Blast updates to guests', (ctx) => NotificationsEditor(config: current)),
    ];

    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
        title: Text(
          current.appName.isNotEmpty ? current.appName : 'Build Your Wedding',
          style: GoogleFonts.playfairDisplay(color: Colors.white, fontWeight: FontWeight.bold),
        ),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'Account',
            icon: const Icon(Icons.account_circle, color: Colors.white),
            onSelected: (value) {
              if (value == 'logout') {
                context.read<WeddingConfigProvider>().clearWedding();
              } else if (value == 'delete') {
                showDialog<void>(context: context, builder: (_) => const _DeleteAccountDialog());
              }
            },
            itemBuilder: (_) => const [
              PopupMenuItem(
                value: 'logout',
                child: ListTile(leading: Icon(Icons.logout), title: Text('Log out')),
              ),
              PopupMenuItem(
                value: 'delete',
                child: ListTile(
                  leading: Icon(Icons.delete_forever, color: Colors.red),
                  title: Text('Delete account', style: TextStyle(color: Colors.red)),
                ),
              ),
            ],
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(vertical: 12),
          children: [
            _PublishBanner(config: current, uid: uid),
            const Divider(height: 1),
            ...sections.map(
              (s) => ListTile(
                leading: Icon(s.icon, color: Colors.black87),
                title: Text(s.title, style: GoogleFonts.merriweather(fontWeight: FontWeight.w600)),
                subtitle: Text(s.subtitle, style: GoogleFonts.merriweather(fontSize: 12, color: Colors.grey[600])),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: s.builder)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Confirms and deletes the couple's account (App Store Guideline 5.1.1(v)).
/// Asks for the password again because Firebase requires a recent sign-in.
class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog();

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  final _password = TextEditingController();
  bool _deleting = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    if (_password.text.isEmpty) {
      setState(() => _error = 'Enter your password to confirm.');
      return;
    }
    setState(() {
      _deleting = true;
      _error = null;
    });
    final provider = context.read<WeddingConfigProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await provider.deleteOwnerAccount(_password.text);
      navigator.pop();
      messenger.showSnackBar(const SnackBar(content: Text('Your account has been deleted.')));
    } on AuthException catch (e) {
      if (mounted) setState(() { _deleting = false; _error = e.message; });
    } catch (_) {
      if (mounted) {
        setState(() {
          _deleting = false;
          _error = "We couldn't delete your account. Please try again.";
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Delete your account?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'This permanently deletes your account, your wedding site and app, '
            'your guest list and RSVPs, and your photos. It can\'t be undone.',
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _password,
            obscureText: true,
            enabled: !_deleting,
            decoration: const InputDecoration(
              labelText: 'Password',
              border: OutlineInputBorder(),
            ),
            onSubmitted: (_) => _delete(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _deleting ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: _deleting ? null : _delete,
          style: TextButton.styleFrom(foregroundColor: Colors.red),
          child: Text(_deleting ? 'Deleting…' : 'Delete account'),
        ),
      ],
    );
  }
}

class _BuilderSection {
  final String title;
  final IconData icon;
  final String subtitle;
  final WidgetBuilder builder;
  _BuilderSection(this.title, this.icon, this.subtitle, this.builder);
}

class _PublishBanner extends StatefulWidget {
  final WeddingConfig config;
  final String? uid;
  const _PublishBanner({required this.config, required this.uid});

  @override
  State<_PublishBanner> createState() => _PublishBannerState();
}

class _PublishBannerState extends State<_PublishBanner> {
  bool _isSaving = false;
  final _writer = WeddingConfigWriter();

  Future<void> _togglePublish() async {
    final uid = widget.uid;
    if (uid == null) return;
    setState(() => _isSaving = true);
    try {
      final newValue = !widget.config.isPublished;
      await _writer.setPublished(uid, newValue);
      if (mounted) {
        context.read<WeddingConfigProvider>().applyLocalUpdate(
              widget.config.copyWith(isPublished: newValue),
            );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not update: $e'), backgroundColor: Colors.red),
        );
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isPublished = widget.config.isPublished;
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 8, 16, 8),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: isPublished ? const Color(0xFFE8F5E9) : const Color(0xFFFFF3E0),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          Icon(isPublished ? Icons.check_circle : Icons.hourglass_empty,
              color: isPublished ? Colors.green[700] : Colors.orange[700]),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isPublished ? 'Your wedding is live' : 'Not published yet',
                  style: GoogleFonts.merriweather(fontWeight: FontWeight.bold),
                ),
                if (widget.config.websiteSlug.isNotEmpty)
                  Text(
                    widget.config.websiteSlug,
                    style: GoogleFonts.merriweather(fontSize: 12, color: Colors.grey[700]),
                  ),
              ],
            ),
          ),
          TextButton(
            onPressed: (_isSaving || widget.uid == null) ? null : _togglePublish,
            child: Text(isPublished ? 'Unpublish' : 'Publish'),
          ),
        ],
      ),
    );
  }
}
