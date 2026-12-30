import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:flutter_template/settings.dart';
import 'package:flutter_template/itinerary.dart';
import 'package:flutter_template/our_story.dart';
import 'package:flutter_template/our_family.dart';
import 'package:flutter_template/photo_gallery.dart';
import 'package:flutter_template/wedding_party.dart';
import 'package:flutter_template/registry.dart';
import 'package:flutter_template/travel.dart';
import 'package:flutter_template/rsvpForm.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';
import 'package:flutter_template/theme/brand.dart';
import 'package:flutter_template/theme/wedding_theme.dart';

/// A single entry in the bottom navigation bar.
class _NavItem {
  final IconData icon;
  final String label;
  final Widget Function() screenBuilder;

  /// Whether the screen this bar sits in is this item's screen.
  final bool Function(BuildContext) isCurrent;

  const _NavItem({required this.icon, required this.label, required this.screenBuilder, required this.isCurrent});
}

bool _inside<T extends Widget>(BuildContext c) => c.findAncestorWidgetOfExactType<T>() != null;

/// The frame around every guest screen: the page in the couple's colours and
/// a bottom menu with a labelled tab for each part of their wedding, the
/// same parts as the menu on their website.
class Layout extends StatelessWidget {
  final String title;
  final Widget body;

  const Layout({super.key, required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final style = SiteStyle.of(context);

    // Only show tabs for screens the couple has actually enabled.
    // Home is always available; everything else is opt-in via config flags.
    final others = <_NavItem>[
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
    final onOther = others.any((i) => i.isCurrent(context));
    final navItems = <_NavItem>[
      _NavItem(icon: Icons.home_outlined, label: 'Home', screenBuilder: _popToHome, isCurrent: (_) => !onOther),
      ...others,
    ];

    // Up to five tabs share the width; more scroll sideways, like the
    // website's menu on a phone.
    final scrolls = navItems.length > 5;
    Widget tab(_NavItem item) {
      final current = item.isCurrent(context);
      final color = current ? style.ink : style.ink.withValues(alpha: 0.55);
      return InkWell(
        onTap: current
            ? null
            : () {
                if (item.label == 'Home') {
                  Navigator.popUntil(context, (route) => route.isFirst);
                } else {
                  Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => item.screenBuilder()));
                }
              },
        child: SizedBox(
          width: scrolls ? 72 : null,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Icon(item.icon, color: color, size: 22, semanticLabel: item.label),
              const SizedBox(height: 3),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.fade,
                softWrap: false,
                style: TextStyle(
                  fontFamily: Brand.sans,
                  fontSize: 11,
                  color: color,
                  fontWeight: current ? FontWeight.w600 : FontWeight.w400,
                ),
              ),
            ]),
          ),
        ),
      );
    }

    return Scaffold(
      resizeToAvoidBottomInset: false,
      backgroundColor: style.bg,
      body: Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom,
        ),
        child: body,
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: style.bg,
          border: Border(top: BorderSide(color: style.line)),
        ),
        child: SafeArea(
          top: false,
          child: scrolls
              ? SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Row(children: navItems.map(tab).toList()),
                )
              : Row(children: navItems.map((i) => Expanded(child: tab(i))).toList()),
        ),
      ),
    );
  }

  // Placeholder builder for Home — never actually invoked since the
  // onPressed handler intercepts the home icon and pops instead.
  static Widget _popToHome() => const SizedBox.shrink();
}
