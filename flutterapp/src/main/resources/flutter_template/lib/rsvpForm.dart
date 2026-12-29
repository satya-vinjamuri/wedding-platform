import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

class RSVPFormScreen extends StatefulWidget {
  const RSVPFormScreen({super.key});

  @override
  State<RSVPFormScreen> createState() => _RSVPFormScreenState();
}

class _RSVPFormScreenState extends State<RSVPFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final nameController = TextEditingController();
  final phoneController = TextEditingController();

  // RSVP reads/writes go through app-generator's Firestore-backed proxy —
  // see app-generator/routes/rsvp.js. This replaces the old approach of
  // every couple's app hitting the same hardcoded Google Apps Script URL.
  static const String _rsvpProxyBaseUrl =
      'https://wedding-platform.onrender.com/api/rsvp';

  String? guestId;
  int? allowedGuests;
  List<String> invitedEvents = [];
  Map<String, String> eventResponses = {};
  int selectedGuestCount = 1;
  bool smsOptIn = false;
  bool isFound = false;
  bool isConfirmed = false;
  String statusMessage = '';
  bool loading = false;

  Future<void> lookupGuest() async {
    final slug = context.read<WeddingConfigProvider>().currentSlug;
    if (slug == null) {
      setState(() => statusMessage = 'Unable to find this wedding. Please try again.');
      return;
    }

    setState(() {
      loading = true;
      isFound = false;
      isConfirmed = false;
      statusMessage = '';
    });

    final name = Uri.encodeQueryComponent(nameController.text.trim());
    final phone = Uri.encodeQueryComponent(phoneController.text.trim());
    final url = '$_rsvpProxyBaseUrl/$slug/lookup?name=$name&phone=$phone';

    try {
      final response = await http.get(Uri.parse(url));
      final data = jsonDecode(response.body);

      if (response.statusCode == 200) {
        setState(() {
          guestId = data['id'];
          allowedGuests = (data['allowedGuests'] as num?)?.toInt() ?? 1;
          invitedEvents = List<String>.from(data['invitedEvents'] ?? []);
          eventResponses = Map<String, String>.from(
            (data['eventResponses'] as Map?)?.map((k, v) => MapEntry(k.toString(), v.toString())) ?? {},
          );
          selectedGuestCount = (data['guestsAttending'] as num?)?.toInt() ?? 1;
          if (selectedGuestCount < 1) selectedGuestCount = 1;
          if (selectedGuestCount > allowedGuests!) selectedGuestCount = allowedGuests!;
          smsOptIn = data['smsOptIn'] == true;
          isFound = true;
        });
      } else {
        statusMessage = data['error'] ?? 'Guest not found. Please check your details.';
      }
    } catch (e) {
      statusMessage = 'Unexpected error: $e';
    }

    setState(() => loading = false);
  }

  Future<void> confirmRSVP() async {
    final slug = context.read<WeddingConfigProvider>().currentSlug;
    if (slug == null || guestId == null) return;

    setState(() => loading = true);

    final anyYes = eventResponses.values.any((v) => v == 'yes');
    final body = jsonEncode({
      'guestId': guestId,
      'eventResponses': eventResponses,
      'guestsAttending': anyYes ? selectedGuestCount : 0,
      'smsOptIn': smsOptIn,
    });

    try {
      final response = await http.post(
        Uri.parse('$_rsvpProxyBaseUrl/$slug/submit'),
        headers: {'Content-Type': 'application/json'},
        body: body,
      );

      if (response.statusCode == 200) {
        if (mounted) {
          setState(() => isConfirmed = true);
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text("Thank you for confirming your RSVP!"),
              backgroundColor: Colors.black,
            ),
          );
        }
      } else {
        // The server says what's wrong, e.g. an event left without a reply.
        String message = "Your RSVP didn't go through. Please try again.";
        try {
          final data = jsonDecode(response.body);
          if (data is Map && data['error'] is String) message = data['error'];
        } catch (_) {}
        setState(() => statusMessage = message);
      }
    } catch (e) {
      setState(() => statusMessage = "Unexpected error: $e");
    }

    setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('RSVP',
            style: GoogleFonts.playfairDisplay(
              color: Colors.white,
              fontWeight: FontWeight.bold,
              fontSize: 22,
            )),
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
      ),
      body: Padding(
        padding: const EdgeInsets.all(24.0),
        child: loading
            ? const Center(
                child: CircularProgressIndicator(color: Colors.black))
            : SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (!isFound) ...[
                      Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            TextFormField(
                              controller: nameController,
                              style: const TextStyle(fontSize: 22),
                              decoration: const InputDecoration(
                                labelText: 'Full Name',
                                labelStyle: TextStyle(fontSize: 16),
                                contentPadding: EdgeInsets.symmetric(
                                    vertical: 20, horizontal: 12),
                              ),
                              validator: (value) => value == null || value.isEmpty
                                  ? 'Required'
                                  : null,
                            ),
                            const SizedBox(height: 20),
                            TextFormField(
                              controller: phoneController,
                              keyboardType: TextInputType.phone,
                              style: const TextStyle(fontSize: 22),
                              decoration: const InputDecoration(
                                labelText: 'Phone Number',
                                labelStyle: TextStyle(fontSize: 16),
                                contentPadding: EdgeInsets.symmetric(
                                    vertical: 20, horizontal: 12),
                              ),
                              validator: (value) => value == null || value.isEmpty
                                  ? 'Required'
                                  : null,
                            ),
                            const SizedBox(height: 28),
                            ElevatedButton(
                              onPressed: () {
                                if (_formKey.currentState!.validate()) {
                                  lookupGuest();
                                }
                              },
                              child: Text(
                                'Look Up Invitation',
                                style: GoogleFonts.playfairDisplay(
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            if (statusMessage.isNotEmpty) ...[
                              const SizedBox(height: 16),
                              Text(
                                statusMessage,
                                style: const TextStyle(
                                  color: Colors.redAccent,
                                  fontSize: 16,
                                  fontWeight: FontWeight.w500,
                                ),
                                textAlign: TextAlign.center,
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 24),
                    if (isFound && !isConfirmed) ...[
                      Text(
                        nameController.text.trim() +
                            ((allowedGuests ?? 0) > 1 ? ' and family' : ''),
                        style: GoogleFonts.playfairDisplay(
                          fontSize: 24,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 20),
                      ...invitedEvents.map((event) => Padding(
                            padding: const EdgeInsets.only(bottom: 16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Will you attend $event?',
                                    style: const TextStyle(
                                        fontSize: 16, fontWeight: FontWeight.w500)),
                                Row(
                                  children: [
                                    Radio<String>(
                                      value: 'yes',
                                      groupValue: eventResponses[event],
                                      onChanged: (value) => setState(
                                          () => eventResponses[event] = value!),
                                    ),
                                    const Text('Yes'),
                                    Radio<String>(
                                      value: 'no',
                                      groupValue: eventResponses[event],
                                      onChanged: (value) => setState(
                                          () => eventResponses[event] = value!),
                                    ),
                                    const Text('No'),
                                  ],
                                ),
                              ],
                            ),
                          )),
                      if (eventResponses.values.any((v) => v == 'yes')) ...[
                        const Text('How many guests are attending?'),
                        DropdownButton<int>(
                          value: selectedGuestCount,
                          onChanged: (int? newValue) {
                            setState(() {
                              selectedGuestCount = newValue!;
                            });
                          },
                          items: List.generate(
                            allowedGuests ?? 1,
                            (index) => DropdownMenuItem(
                              value: index + 1,
                              child: Text('${index + 1}'),
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 12),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        value: smsOptIn,
                        onChanged: (value) => setState(() => smsOptIn = value ?? false),
                        title: const Text('I agree to receive wedding reminders via SMS.'),
                      ),
                      if (statusMessage.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Text(
                          statusMessage,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Colors.redAccent, fontSize: 15),
                        ),
                      ],
                      const SizedBox(height: 12),
                      ElevatedButton(
                        // Every invited event needs a yes or no.
                        onPressed: invitedEvents.isNotEmpty &&
                                invitedEvents.every((e) => (eventResponses[e] ?? '').isNotEmpty)
                            ? confirmRSVP
                            : null,
                        child: const Text('Submit RSVP'),
                      ),
                    ],
                    if (isConfirmed) ...[
                      const SizedBox(height: 20),
                      const Text(
                        'Thank you for confirming your RSVP. We’re excited to celebrate with you!',
                        style: TextStyle(
                            fontSize: 18, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 20),
                      ElevatedButton(
                        onPressed: () {
                          setState(() {
                            isConfirmed = false;
                          });
                        },
                        child: const Text('Change RSVP'),
                      ),
                    ]
                  ],
                ),
              ),
      ),
    );
  }
}
