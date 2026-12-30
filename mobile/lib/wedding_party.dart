import 'package:flutter/material.dart';
import 'package:flutter_template/theme/wedding_theme.dart';
import 'package:provider/provider.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_template/common/layout/layout.dart';
import 'package:flutter_template/models/party_member.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';

class WeddingPartyScreen extends StatelessWidget {
  const WeddingPartyScreen({super.key});

  Widget _buildMemberCard(BuildContext context, PartyMember member) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        children: [
          ClipOval(
            child: member.imageUrl.isNotEmpty
                ? CachedNetworkImage(
                    imageUrl: member.imageUrl,
                    width: 120,
                    height: 120,
                    fit: BoxFit.cover,
                    placeholder: (context, url) => const SizedBox(
                      width: 120,
                      height: 120,
                      child: Center(child: CircularProgressIndicator()),
                    ),
                    errorWidget: (context, url, error) => Icon(
                      Icons.person,
                      size: 80,
                      color: SiteStyle.of(context).soft,
                    ),
                  )
                : Container(
                    width: 120,
                    height: 120,
                    color: SiteStyle.of(context).line,
                    child: Icon(Icons.person, size: 60, color: SiteStyle.of(context).soft),
                  ),
          ),
          const SizedBox(height: 8),
          Text(
            member.name,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              color: SiteStyle.of(context).ink,
            ),
            textAlign: TextAlign.center,
          ),
          if (member.role.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              member.role,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: SiteStyle.of(context).ink,
              ),
              textAlign: TextAlign.center,
            ),
          ],
          if (member.relation.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              member.relation,
              style: TextStyle(fontSize: 13, color: SiteStyle.of(context).soft),
              textAlign: TextAlign.center,
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSection(BuildContext context, String label, List<PartyMember> members) {
    if (members.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: SiteStyle.of(context).display(fontSize: 20,),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 16,
            runSpacing: 8,
            alignment: WrapAlignment.center,
            children: members.map((e) => _buildMemberCard(context, e)).toList(),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final bridalParty = config?.bridalParty ?? const [];
    final groomParty = config?.groomParty ?? const [];
    final hasAnyParty = bridalParty.isNotEmpty || groomParty.isNotEmpty;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Wedding Party',
        ),
      ),
      body: Layout(
        title: '',
        body: hasAnyParty
            ? SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildSection(context, 'Bridal Party', bridalParty),
                    _buildSection(context, 'Groom Party', groomParty),
                  ],
                ),
              )
            : Center(
                child: Text(
                  'No wedding party members have been added yet.',
                  style: TextStyle(fontSize: 15, color: SiteStyle.of(context).soft),
                ),
              ),
      ),
    );
  }
}
