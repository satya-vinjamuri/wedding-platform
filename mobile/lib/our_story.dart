import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_template/common/layout/layout.dart';
import 'package:flutter_template/models/story_section.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

/// Renders the couple's "Our Story" narrative: a series of title/paragraph/
/// image blocks, matching what the web designer's OurStory step writes to
/// `storySections[]` in Firestore.
class OurStoryScreen extends StatelessWidget {
  const OurStoryScreen({super.key});

  Widget _buildSection(StorySection section) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (section.imageUrl.isNotEmpty)
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: CachedNetworkImage(
                imageUrl: section.imageUrl,
                width: double.infinity,
                height: 220,
                fit: BoxFit.cover,
                placeholder: (context, url) => const SizedBox(
                  height: 220,
                  child: Center(child: CircularProgressIndicator()),
                ),
                errorWidget: (context, url, error) => Container(
                  height: 220,
                  color: Colors.grey[300],
                  child: const Icon(Icons.image_not_supported, size: 40),
                ),
              ),
            ),
          if (section.imageUrl.isNotEmpty) const SizedBox(height: 12),
          if (section.title.isNotEmpty)
            Text(
              section.title,
              style: GoogleFonts.playfairDisplay(
                fontSize: 20,
                fontWeight: FontWeight.bold,
              ),
            ),
          if (section.paragraph.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              section.paragraph,
              style: GoogleFonts.merriweather(fontSize: 15, height: 1.5),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final sections = config?.storySections ?? const [];

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Our Story',
          style: GoogleFonts.playfairDisplay(
            color: Colors.white,
            fontWeight: FontWeight.bold,
            fontSize: 22,
          ),
        ),
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
      ),
      body: Layout(
        title: '',
        body: sections.isNotEmpty
            ? SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: sections.map(_buildSection).toList(),
                ),
              )
            : Center(
                child: Text(
                  'The couple hasn\'t shared their story yet.',
                  style: GoogleFonts.merriweather(fontSize: 15, color: Colors.black54),
                ),
              ),
      ),
    );
  }
}
