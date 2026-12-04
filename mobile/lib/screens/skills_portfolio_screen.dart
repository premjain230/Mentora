import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/skills_service.dart';
import '../theme/design_tokens.dart';
import '../widgets/app_components.dart';

class SkillsPortfolioScreen extends StatefulWidget {
  const SkillsPortfolioScreen({super.key});

  @override
  State<SkillsPortfolioScreen> createState() => _SkillsPortfolioScreenState();
}

class _SkillsPortfolioScreenState extends State<SkillsPortfolioScreen> {
  bool _loading = true;
  String? _banner;
  List<SkillProjectItem> _projects = const [];
  List<SkillPathProgressItem> _progress = const [];
  final Map<String, bool> _consentMap = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final svc = SkillsService(ApiClient(context.read<AuthService>()));
      final res = await Future.wait<dynamic>([
        svc.fetchProjects().catchError((_) => <SkillProjectItem>[]),
        svc.fetchAllProgress().catchError((_) => <SkillPathProgressItem>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _projects = res[0] as List<SkillProjectItem>;
        _progress = res[1] as List<SkillPathProgressItem>;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _banner = e.toString();
        _loading = false;
      });
    }
  }

  Future<void> _toggleCompleted(SkillProjectItem proj) async {
    final next = proj.status == 'completed' ? 'active' : 'completed';
    try {
      final svc = SkillsService(ApiClient(context.read<AuthService>()));
      final updated = await svc.setProjectStatus(projectId: proj.id, status: next);
      if (!mounted) return;
      setState(() {
        _projects = _projects.map((p) => p.id == proj.id ? updated : p).toList();
        _banner = next == 'completed' ? 'Marked project completed.' : 'Moved back to active.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _banner = e.toString());
    }
  }

  Future<void> _toggleVisibility(SkillProjectItem proj) async {
    final nextPublic = !proj.isPublicPortfolio;
    if (nextPublic && _consentMap[proj.id] != true) {
      setState(() => _banner = 'Check the explicit permission box before sharing a project.');
      return;
    }
    try {
      final svc = SkillsService(ApiClient(context.read<AuthService>()));
      final updated = await svc.setPortfolioVisibility(
        projectId: proj.id,
        isPublicPortfolio: nextPublic,
        explicitConsent: nextPublic,
      );
      if (!mounted) return;
      setState(() {
        _projects = _projects.map((p) => p.id == proj.id ? updated : p).toList();
        _banner = nextPublic ? 'Portfolio opt-in enabled.' : 'Project set back to private.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _banner = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);
    final completedCount = _projects.where((p) => p.status == 'completed').length;
    final totalLessonsDone =
        _progress.fold<int>(0, (sum, p) => sum + p.completedLessonIds.length);

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        title: const Text('Skills Portfolio'),
        backgroundColor: c.bg,
        foregroundColor: c.text,
        elevation: 0,
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(LATokens.space4),
          children: [
            if (_banner != null) ...[
              LACard(
                backgroundColor: c.accentSoft,
                padding: const EdgeInsets.all(LATokens.space3),
                child: Text(_banner!, style: TextStyle(fontSize: LATokens.fsSm, color: c.text)),
              ),
              const SizedBox(height: LATokens.space3),
            ],
            Row(
              children: [
                Expanded(
                  child: StatTile(
                    label: 'Lessons Done',
                    value: '$totalLessonsDone',
                    icon: Icons.check_circle_outline_rounded,
                    color: c.accent,
                  ),
                ),
                const SizedBox(width: LATokens.space2),
                Expanded(
                  child: StatTile(
                    label: 'Completed Builds',
                    value: '$completedCount',
                    icon: Icons.folder_special_outlined,
                    color: c.green,
                  ),
                ),
              ],
            ),
            const SizedBox(height: LATokens.space5),
            const SectionHeader(
              icon: Icons.lock_outline_rounded,
              title: 'Saved Projects (Private by Default)',
            ),
            const SizedBox(height: LATokens.space2),
            if (_loading)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_projects.isEmpty)
              const EmptyStateView(
                icon: Icons.layers_outlined,
                title: 'No saved projects yet',
                message: 'Build and save coding or workspace projects on web or desktop to manage them here.',
              )
            else
              ..._projects.map((proj) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: LATokens.space3),
                  child: LACard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                proj.title,
                                style: TextStyle(
                                  fontSize: LATokens.fsMd,
                                  fontWeight: FontWeight.w600,
                                  color: c.text,
                                ),
                              ),
                            ),
                            Text(
                              proj.status == 'completed' ? 'Completed' : 'In Progress',
                              style: TextStyle(
                                fontSize: LATokens.fsXs,
                                fontWeight: FontWeight.w600,
                                color: proj.status == 'completed' ? c.green : c.textMuted,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${proj.fileCount} files · ${proj.runtimeKind.toUpperCase()} · ${proj.isPublicPortfolio ? "Portfolio Opt-In" : "Private"}',
                          style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary),
                        ),
                        if (!proj.isPublicPortfolio) ...[
                          const SizedBox(height: 8),
                          CheckboxListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            value: _consentMap[proj.id] == true,
                            onChanged: (v) => setState(() => _consentMap[proj.id] = v ?? false),
                            title: Text(
                              'Allow showcase in my opt-in portfolio',
                              style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary),
                            ),
                          ),
                        ],
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () => _toggleCompleted(proj),
                                child: Text(proj.status == 'completed' ? 'Mark Active' : 'Mark Complete'),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton(
                                onPressed: () => _toggleVisibility(proj),
                                child: Text(proj.isPublicPortfolio ? 'Make Private' : 'Opt-In Share'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}
