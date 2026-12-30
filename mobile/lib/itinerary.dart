import 'package:flutter/material.dart';
import 'package:flutter_template/theme/wedding_theme.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/common/layout/layout.dart';
import 'package:flutter_template/models/wedding_event.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

class ItineraryScreen extends StatelessWidget {
  const ItineraryScreen({super.key});

  Widget _buildEventCard(BuildContext context, WeddingEvent event) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              event.name,
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 4),
            if (event.date.isNotEmpty || event.timeRangeLabel.isNotEmpty)
              Text(
                [event.date, event.timeRangeLabel]
                    .where((s) => s.isNotEmpty)
                    .join(' · '),
                style: TextStyle(fontSize: 14, color: SiteStyle.of(context).ink),
              ),
            if (event.location.isNotEmpty)
              Text(
                event.location,
                style: TextStyle(fontSize: 14, color: SiteStyle.of(context).soft),
              ),
            if (event.dressCode.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  'Dress code: ${event.dressCode}',
                  style: TextStyle(
                    fontSize: 13,
                    fontStyle: FontStyle.italic,
                    color: SiteStyle.of(context).soft,
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildSection(BuildContext context, String label, List<WeddingEvent> events) {
    if (events.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: SiteStyle.of(context).display(fontSize: 20,),
          ),
          const SizedBox(height: 8),
          ...events.map((e) => _buildEventCard(context, e)),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final brideEvents = config?.brideEvents ?? const [];
    final groomEvents = config?.groomEvents ?? const [];
    final weddingEvents = config?.weddingEvents ?? const [];
    final hasAnyEvents =
        brideEvents.isNotEmpty || groomEvents.isNotEmpty || weddingEvents.isNotEmpty;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Wedding Itinerary',
        ),
      ),
      body: Layout(
        title: '',
        body: hasAnyEvents
            ? SingleChildScrollView(
                padding: const EdgeInsets.all(16.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildSection(context, 'Wedding Events', weddingEvents),
                    _buildSection(context, 'Bride Events', brideEvents),
                    _buildSection(context, 'Groom Events', groomEvents),
                  ],
                ),
              )
            : Center(
                child: Text(
                  'No itinerary has been added yet.',
                  style: TextStyle(fontSize: 15, color: SiteStyle.of(context).soft),
                ),
              ),
      ),
    );
  }
}
