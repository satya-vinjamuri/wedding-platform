import 'package:flutter/material.dart';
import 'package:flutter_template/theme/wedding_theme.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  Future<void> _lockApp(BuildContext context) async {
    // Clear wedding session — returns user to the entry screen via AppShell
    await context.read<WeddingConfigProvider>().clearWedding();
  }

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    // Signed-in members never see the guest password, so nothing to lock.
    final passwordRequired = (config?.enablePassword ?? false) &&
        !context.watch<WeddingConfigProvider>().isMemberSession;
    final faqs = config?.faqs ?? const [];
    final contacts = config?.contactInfo ?? const [];

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Settings',
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (passwordRequired) ...[
              ElevatedButton.icon(
                onPressed: () => _lockApp(context),
                icon: const Icon(Icons.lock),
                label: Text(
                  'Lock App (Require Re-authentication)',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(height: 32),
            ],

            // FAQ Accordion
            if (faqs.isNotEmpty) ...[
              ExpansionTile(
                title: Text(
                  'FAQs',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: SiteStyle.of(context).ink,
                  ),
                ),
                children: faqs
                    .map(
                      (faq) => ListTile(
                        title: Text(faq.displayQuestion, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                        subtitle: Text(faq.answer, style: TextStyle(fontSize: 15, height: 1.45, color: SiteStyle.of(context).soft)),
                      ),
                    )
                    .toList(),
              ),
              const Divider(thickness: 1.0),
            ],

            // Contact Info Accordion
            if (contacts.isNotEmpty)
              ExpansionTile(
                title: Text(
                  'Contact Information',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: SiteStyle.of(context).ink,
                  ),
                ),
                children: contacts
                    .map(
                      (contact) => ListTile(
                        title: Text(
                          contact.name,
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        subtitle: Text(
                          [contact.email, contact.phone]
                              .where((s) => s.isNotEmpty)
                              .join(' · '),
                          style: TextStyle(fontSize: 14),
                        ),
                      ),
                    )
                    .toList(),
              ),

            if (faqs.isEmpty && contacts.isEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 16),
                child: Text(
                  'No FAQs or contact info have been added yet.',
                  style: TextStyle(fontSize: 15, color: SiteStyle.of(context).soft),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
