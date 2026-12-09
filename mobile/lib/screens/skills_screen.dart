import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/skills_service.dart';
import '../theme/design_tokens.dart';
import '../widgets/app_components.dart';
import 'skill_detail_screen.dart';
import 'skills_portfolio_screen.dart';

class SkillsScreen extends StatefulWidget {
  const SkillsScreen({super.key});

  @override
  State<SkillsScreen> createState() => _SkillsScreenState();
}

class _SkillsScreenState extends State<SkillsScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  SkillsCatalogData _catalog = SkillsService.fallbackCatalog;
  Map<String, SkillPathProgressItem> _progressByPath = {};
  int _savedProjectsCount = 0;
  String _selectedPillar = 'all';
  String _query = '';
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final svc = SkillsService(ApiClient(context.read<AuthService>()));
      final res = await Future.wait<dynamic>([
        svc.fetchCatalog(),
        svc.fetchAllProgress().catchError((_) => <SkillPathProgressItem>[]),
        svc.fetchProjects().catchError((_) => <SkillProjectItem>[]),
      ]);
      final catData = res[0] as SkillsCatalogData;
      final progList = res[1] as List<SkillPathProgressItem>;
      final projects = res[2] as List<SkillProjectItem>;

      final map = <String, SkillPathProgressItem>{};
      for (final p in progList) {
        map[p.pathId] = p;
      }

      if (!mounted) return;
      setState(() {
        _catalog = catData;
        _progressByPath = map;
        _savedProjectsCount = projects.length;
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);
    final filteredCats = _catalog.categories.where((cat) {
      if (_selectedPillar != 'all' && cat.pillarId != _selectedPillar) return false;
      if (_query.isEmpty) return true;
      final q = _query.toLowerCase();
      return cat.name.toLowerCase().contains(q) ||
          cat.tagline.toLowerCase().contains(q);
    }).toList();

    final lessonsDone = _progressByPath.values
        .fold<int>(0, (sum, p) => sum + p.completedLessonIds.length);
    final exploredSkills = _progressByPath.values
        .where((p) => p.completedLessonIds.isNotEmpty)
        .map((p) => p.categoryId)
        .toSet()
        .length;

    return Scaffold(
      backgroundColor: c.bg,
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.all(LATokens.space4),
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Skills',
                        style: TextStyle(
                          fontSize: LATokens.fs2xl,
                          fontWeight: FontWeight.w700,
                          color: c.text,
                        ),
                      ),
                      Text(
                        'Learn · Practise · Build · Demonstrate',
                        style: TextStyle(fontSize: LATokens.fsXs, color: c.textMuted),
                      ),
                    ],
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const SkillsPortfolioScreen()),
                      ).then((_) {
                        if (mounted) _load();
                      });
                    },
                    icon: const Icon(Icons.folder_outlined, size: 17),
                    label: const Text('Portfolio'),
                  ),
                ],
              ),
              const SizedBox(height: LATokens.space4),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      label: 'Explored',
                      value: '$exploredSkills/${_catalog.categories.length}',
                      icon: Icons.explore_outlined,
                      color: c.accent,
                    ),
                  ),
                  const SizedBox(width: LATokens.space2),
                  Expanded(
                    child: StatTile(
                      label: 'Steps Done',
                      value: '$lessonsDone',
                      icon: Icons.check_circle_outline_rounded,
                      color: c.green,
                    ),
                  ),
                  const SizedBox(width: LATokens.space2),
                  Expanded(
                    child: StatTile(
                      label: 'Projects',
                      value: '$_savedProjectsCount',
                      icon: Icons.work_outline_rounded,
                      color: c.amber,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: LATokens.space4),
              LASearchField(
                controller: _searchCtrl,
                hint: 'Filter AI, Data, Design, Business...',
                onChanged: (v) => setState(() => _query = v.trim()),
              ),
              const SizedBox(height: LATokens.space3),
              SizedBox(
                height: 36,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: const Text('All'),
                        selected: _selectedPillar == 'all',
                        onSelected: (_) => setState(() => _selectedPillar = 'all'),
                      ),
                    ),
                    ..._catalog.pillars.map(
                      (p) => Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(p.name),
                          selected: _selectedPillar == p.id,
                          onSelected: (_) => setState(() => _selectedPillar = p.id),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: LATokens.space4),
              const SectionHeader(
                icon: Icons.apps_rounded,
                title: 'Skill Categories',
              ),
              const SizedBox(height: LATokens.space2),
              if (_loading && _catalog.categories.isEmpty)
                const Center(child: CircularProgressIndicator())
              else
                ...filteredCats.map((cat) {
                  final catPaths =
                      _catalog.paths.where((p) => p.categoryId == cat.id).toList();
                  return Padding(
                    padding: const EdgeInsets.only(bottom: LATokens.space2),
                    child: LACard(
                      onTap: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => SkillDetailScreen(
                              category: cat,
                              paths: catPaths,
                              progressByPath: _progressByPath,
                              onProgressChanged: _load,
                            ),
                          ),
                        );
                      },
                      padding: const EdgeInsets.all(LATokens.space3),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(
                              color: c.accentSoft,
                              borderRadius: BorderRadius.circular(LATokens.radiusMd),
                            ),
                            child: Icon(Icons.auto_awesome_outlined, size: 20, color: c.accent),
                          ),
                          const SizedBox(width: LATokens.space3),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  cat.name,
                                  style: TextStyle(
                                    fontSize: LATokens.fsBase,
                                    fontWeight: FontWeight.w600,
                                    color: c.text,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  cat.tagline,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary),
                                ),
                              ],
                            ),
                          ),
                          Icon(Icons.chevron_right_rounded, color: c.textMuted),
                        ],
                      ),
                    ),
                  );
                }),
            ],
          ),
        ),
      ),
    );
  }
}
