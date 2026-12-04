import 'package:flutter/material.dart';
import '../services/skills_service.dart';
import '../theme/design_tokens.dart';
import '../widgets/app_components.dart';
import 'skill_lesson_screen.dart';

class SkillDetailScreen extends StatefulWidget {
  final SkillCategoryItem category;
  final List<SkillPathItem> paths;
  final Map<String, SkillPathProgressItem> progressByPath;
  final VoidCallback onProgressChanged;

  const SkillDetailScreen({
    super.key,
    required this.category,
    required this.paths,
    required this.progressByPath,
    required this.onProgressChanged,
  });

  @override
  State<SkillDetailScreen> createState() => _SkillDetailScreenState();
}

class _SkillDetailScreenState extends State<SkillDetailScreen> {
  String _readableStep(String id) {
    return id
        .replaceAll(RegExp(r'^(web|py|ai|ds|sec|aip|nc|ux|gd|vid|mkt|biz)-'), '')
        .split('-')
        .map((w) => w.isEmpty ? '' : '${w[0].toUpperCase()}${w.substring(1)}')
        .join(' ');
  }

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        title: Text(widget.category.shortName),
        backgroundColor: c.bg,
        foregroundColor: c.text,
        elevation: 0,
      ),
      body: ListView(
        padding: const EdgeInsets.all(LATokens.space4),
        children: [
          LACard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.category.studioName,
                  style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w600, color: c.accent),
                ),
                const SizedBox(height: 4),
                Text(
                  widget.category.name,
                  style: TextStyle(fontSize: LATokens.fsXl, fontWeight: FontWeight.w700, color: c.text),
                ),
                const SizedBox(height: 6),
                Text(
                  widget.category.tagline,
                  style: TextStyle(fontSize: LATokens.fsSm, color: c.textSecondary, height: 1.45),
                ),
              ],
            ),
          ),
          const SizedBox(height: LATokens.space5),
          ...widget.paths.map((p) {
            final prog = widget.progressByPath[p.id];
            final doneIds = prog?.completedLessonIds ?? const [];
            return Padding(
              padding: const EdgeInsets.only(bottom: LATokens.space4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SectionHeader(
                    icon: Icons.route_rounded,
                    title: p.title,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${p.level} · ${doneIds.length}/${p.lessonIds.length} steps completed',
                    style: TextStyle(fontSize: LATokens.fsXs, color: c.textMuted),
                  ),
                  const SizedBox(height: LATokens.space2),
                  ...List.generate(p.lessonIds.length, (idx) {
                    final lid = p.lessonIds[idx];
                    final isDone = doneIds.contains(lid);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: LATokens.space2),
                      child: LACard(
                        padding: const EdgeInsets.all(LATokens.space3),
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => SkillLessonScreen(
                                category: widget.category,
                                path: p,
                                lessonId: lid,
                                stepNumber: idx + 1,
                                initiallyCompleted: isDone,
                              ),
                            ),
                          );
                          widget.onProgressChanged();
                        },
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 14,
                              backgroundColor: isDone ? c.greenSoft : c.accentSoft,
                              child: Text(
                                isDone ? '✓' : '${idx + 1}',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: isDone ? c.green : c.accent,
                                ),
                              ),
                            ),
                            const SizedBox(width: LATokens.space3),
                            Expanded(
                              child: Text(
                                _readableStep(lid),
                                style: TextStyle(
                                  fontSize: LATokens.fsBase,
                                  fontWeight: FontWeight.w600,
                                  color: c.text,
                                ),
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
            );
          }),
        ],
      ),
    );
  }
}
