import 'package:flutter/material.dart';
import 'package:flutter_template/theme/wedding_theme.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter_template/common/layout/layout.dart';
import 'package:flutter_template/models/travel_places.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

/// Venues and places to stay, as the couple wrote them on the website's
/// Travel page. An entry the couple picked from the place search shows its
/// name and address (its first lines) and a link to the map.
class TravelScreen extends StatelessWidget {
  const TravelScreen({super.key});

  static Future<void> _open(Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      debugPrint('Could not open $uri');
    }
  }

  Widget _entry(BuildContext context, String text, TravelPlace? place) {
    final style = SiteStyle.of(context);
    final lines = text.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < lines.length; i++)
              Padding(
                padding: EdgeInsets.only(top: i == 0 ? 0 : 4),
                child: i == 0
                    ? Text(lines[i], style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600))
                    : Text(lines[i], style: TextStyle(fontSize: 14, color: style.soft)),
              ),
            if (place != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: TextButton.icon(
                  style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: style.ink),
                  onPressed: () => _open(travelPlaceMapsUri(place)),
                  icon: const Icon(Icons.directions_outlined, size: 18),
                  label: const Text('Map & directions'),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _section(BuildContext context, String label, List<String> entries, List<TravelPlace?> places) {
    final items = entries.where((e) => e.trim().isNotEmpty).toList();
    if (items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: SiteStyle.of(context).display(fontSize: 20)),
          const SizedBox(height: 8),
          for (final e in items) _entry(context, e, travelPlaceFor(e, places)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final venues = config?.venueDetails ?? const <String>[];
    final hotels = config?.hotelDetails ?? const <String>[];
    final hasAny = config != null && config.hasTravel;

    return Scaffold(
      appBar: AppBar(title: const Text('Travel & stay')),
      body: Layout(
        title: '',
        body: hasAny
            ? SingleChildScrollView(
                padding: const EdgeInsets.all(16.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _section(context, 'Venues', venues, config.venuePlaces),
                    _section(context, 'Where to stay', hotels, config.hotelPlaces),
                  ],
                ),
              )
            : Center(
                child: Text(
                  'No travel details have been added yet.',
                  style: TextStyle(fontSize: 15, color: SiteStyle.of(context).soft),
                ),
              ),
      ),
    );
  }
}
