// Updated photo_gallery.dart with dynamic Drive folder ID

import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/common/layout/layout.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

List<String>? cachedImageUrls;
String? _cachedForFolderId;

/// Extracts a Google Drive folder ID from a couple's pasted share link.
/// Accepts formats like:
///   https://drive.google.com/drive/folders/<id>?usp=sharing
///   https://drive.google.com/drive/u/0/folders/<id>
String? _extractFolderId(String driveUrl) {
  final match = RegExp(r'/folders/([a-zA-Z0-9_-]+)').firstMatch(driveUrl);
  return match?.group(1);
}

class DriveGalleryScreen extends StatefulWidget {
  const DriveGalleryScreen({super.key});

  @override
  State<DriveGalleryScreen> createState() => _DriveGalleryScreenState();
}

class _DriveGalleryScreenState extends State<DriveGalleryScreen> {
  // Gallery fetches go through a server-side proxy (app-generator's
  // /api/gallery/:folderId) so the Drive API key lives only in that
  // server's environment and never ships inside the app binary. The key
  // that used to be hardcoded here was flagged by Google as a publicly
  // exposed/abused credential and must be rotated in the GCP console —
  // do not put a Drive API key back in client code.
  static const String _galleryProxyBaseUrl =
      'https://wedding-platform.onrender.com/api/gallery';

  List<String>? imageUrls;
  bool isFetching = false;
  String? folderId;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final driveUrl =
        context.read<WeddingConfigProvider>().config?.galleryDriveUrl ?? '';
    folderId = _extractFolderId(driveUrl);

    if (folderId == null) return;

    if (cachedImageUrls != null && _cachedForFolderId == folderId) {
      imageUrls = cachedImageUrls;
    } else if (!isFetching) {
      fetchImagesFromDrive();
    }
  }

  Future<void> fetchImagesFromDrive() async {
    if (isFetching || folderId == null) return;
    setState(() => isFetching = true);

    final url = '$_galleryProxyBaseUrl/$folderId';

    try {
      final response = await http.get(Uri.parse(url));
      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        final urls = (data['imageUrls'] as List?) ?? [];

        cachedImageUrls = urls.map<String>((u) => u as String).toList();
        _cachedForFolderId = folderId;

        if (mounted) {
          setState(() => imageUrls = cachedImageUrls);
        }
      } else {
        print('Failed to load images: ${response.body}');
      }
    } catch (e) {
      print('Error fetching images: $e');
    }

    if (mounted) {
      setState(() => isFetching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Photo Gallery',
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
        title: "Photo Gallery",
        body: folderId == null
            ? Center(
                child: Text(
                  'No gallery has been set up yet.',
                  style: GoogleFonts.merriweather(fontSize: 15, color: Colors.black54),
                ),
              )
            : imageUrls == null
            ? const Center(child: CircularProgressIndicator())
            : RefreshIndicator(
                onRefresh: () async {
                  cachedImageUrls = null;
                  await fetchImagesFromDrive();
                },
                child: GridView.builder(
                  padding: const EdgeInsets.all(12),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 3,
                    mainAxisSpacing: 12,
                    crossAxisSpacing: 12,
                  ),
                  itemCount: imageUrls!.length,
                  itemBuilder: (context, index) {
                    final url = imageUrls![index];
                    final isCircle = index % 2 == 0;

                    return GestureDetector(
                      onTap: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => FullImageView(imageUrl: url),
                          ),
                        );
                      },
                      child: ClipRRect(
                        borderRadius:
                            BorderRadius.circular(isCircle ? 999 : 12),
                        child: CachedNetworkImage(
                          imageUrl: url,
                          fit: BoxFit.cover,
                          placeholder: (context, url) =>
                              const Center(child: CircularProgressIndicator()),
                          errorWidget: (context, url, error) =>
                              const Icon(Icons.error),
                        ),
                      ),
                    );
                  },
                ),
              ),
      ),
    );
  }
}

class FullImageView extends StatelessWidget {
  final String imageUrl;

  const FullImageView({super.key, required this.imageUrl});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        iconTheme: const IconThemeData(color: Colors.white),
      ),
      body: Center(
        child: InteractiveViewer(
          child: CachedNetworkImage(
            imageUrl: imageUrl,
            placeholder: (context, url) =>
                const Center(child: CircularProgressIndicator()),
            errorWidget: (context, url, error) =>
                const Icon(Icons.broken_image, color: Colors.white),
          ),
        ),
      ),
    );
  }
}
