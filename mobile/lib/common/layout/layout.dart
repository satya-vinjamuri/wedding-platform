import 'package:flutter/material.dart';
import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/settings.dart';
import 'package:flutter_template/itinerary.dart';
import 'package:flutter_template/our_story.dart';
import 'package:flutter_template/our_family.dart';
import 'package:flutter_template/photo_gallery.dart';
import 'package:flutter_template/wedding_party.dart';
import 'package:flutter_template/registry.dart';
import 'package:flutter_template/travel.dart';
import 'package:flutter_template/rsvpForm.dart';
import 'package:flutter_template/theme/wedding_theme.dart';

/// One part of a wedding, as on the couple's website menu: its icon, label
/// and screen. The wedding's tabs and its More list are built from these
/// (see wedding_shell.dart).
class WeddingPage {
  final IconData icon;
  final String label;
  final Widget Function() screenBuilder;

  /// Kept so older entries read the same; the shell tracks the open tab.
  final bool Function(BuildContext)? isCurrent;

  const WeddingPage({required this.icon, required this.label, required this.screenBuilder, this.isCurrent});
}

typedef _NavItem = WeddingPage;

bool _inside<T extends Widget>(BuildContext c) => c.findAncestorWidgetOfExactType<T>() != null;

/// The parts of the wedding the couple has turned on, in their website's
/// order. Home isn't listed: it's always there.
List<WeddingPage> weddingPages(WeddingConfig? config) {
  return <_NavItem>[
      if (config?.enableStory ?? true)
        _NavItem(icon: Icons.auto_stories_outlined, label: 'Our story', screenBuilder: () => const OurStoryScreen(), isCurrent: _inside<OurStoryScreen>),
      if (config?.enableItinerary ?? true)
        _NavItem(icon: Icons.event_outlined, label: 'Schedule', screenBuilder: () => const ItineraryScreen(), isCurrent: _inside<ItineraryScreen>),
      if (config?.enableWeddingParty ?? false)
        _NavItem(icon: Icons.groups_outlined, label: 'Party', screenBuilder: () => const WeddingPartyScreen(), isCurrent: _inside<WeddingPartyScreen>),
      if (config != null && config.hasFamily)
        _NavItem(icon: Icons.family_restroom_outlined, label: 'Family', screenBuilder: () => const OurFamilyScreen(), isCurrent: _inside<OurFamilyScreen>),
      // A gallery tab only when there's a gallery to show.
      if ((config?.enableGallery ?? false) && (config?.galleryDriveUrl.trim().isNotEmpty ?? false))
        _NavItem(icon: Icons.photo_library_outlined, label: 'Photos', screenBuilder: () => const DriveGalleryScreen(), isCurrent: _inside<DriveGalleryScreen>),
      // Same as the website: a Travel tab only when there's something to show.
      if (config != null && config.hasTravel)
        _NavItem(icon: Icons.hotel_outlined, label: 'Travel', screenBuilder: () => const TravelScreen(), isCurrent: _inside<TravelScreen>),
      if (config?.enableRSVP ?? true)
        _NavItem(icon: Icons.mark_email_read_outlined, label: 'RSVP', screenBuilder: () => const RSVPFormScreen(), isCurrent: _inside<RSVPFormScreen>),
      if (config?.enableRegistry ?? false)
        _NavItem(icon: Icons.card_giftcard_outlined, label: 'Registry', screenBuilder: () => const RegistryScreen(), isCurrent: _inside<RegistryScreen>),
      if (config?.enableSettings ?? true)
        _NavItem(icon: Icons.help_outline, label: 'FAQs', screenBuilder: () => const SettingsScreen(), isCurrent: _inside<SettingsScreen>),
  ];
}

/// The page behind every wedding screen, in the couple's colours. The tabs
/// at the bottom belong to the wedding shell, not to each page, so moving
/// between parts of the wedding never stacks pages.
class Layout extends StatelessWidget {
  final String title;
  final Widget body;

  const Layout({super.key, required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: SiteStyle.of(context).bg,
      body: body,
    );
  }
}
