import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/skills_service.dart';
import '../theme/design_tokens.dart';
import '../widgets/app_components.dart';
import '../widgets/markdown_math_text.dart';

class SkillLessonScreen extends StatefulWidget {
  final SkillCategoryItem category;
  final SkillPathItem path;
  final String lessonId;
  final int stepNumber;
  final bool initiallyCompleted;

  const SkillLessonScreen({
    super.key,
    required this.category,
    required this.path,
    required this.lessonId,
    required this.stepNumber,
    required this.initiallyCompleted,
  });

  @override
  State<SkillLessonScreen> createState() => _SkillLessonScreenState();
}

class _SkillLessonScreenState extends State<SkillLessonScreen> {
  final TextEditingController _questionCtrl = TextEditingController();
  bool _savingProgress = false;
  bool _completed = false;
  bool _askingMentor = false;
  String _mentorReply = '';
  String? _statusMsg;
  bool _statusIsError = false;
  StreamSubscription<String>? _mentorSub;

  @override
  void initState() {
    super.initState();
    _completed = widget.initiallyCompleted;
  }

  @override
  void dispose() {
    _mentorSub?.cancel();
    _questionCtrl.dispose();
    super.dispose();
  }

  String _readableLessonTitle(String id) {
    return id
        .replaceAll(RegExp(r'^(web|py|ai|ds|sec|aip|nc|ux|gd|vid|mkt|biz)-'), '')
        .split('-')
        .map((w) => w.isEmpty ? '' : '${w[0].toUpperCase()}${w.substring(1)}')
        .join(' ');
  }

  Future<void> _markCompleted() async {
    setState(() {
      _savingProgress = true;
      _statusMsg = null;
      _statusIsError = false;
    });
    try {
      final svc = SkillsService(ApiClient(context.read<AuthService>()));
      await svc.completeLesson(
        categoryId: widget.category.id,
        pathId: widget.path.id,
        lessonId: widget.lessonId,
      );
      if (!mounted) return;
      setState(() {
        _completed = true;
        _savingProgress = false;
        _statusIsError = false;
        _statusMsg = 'Step recorded in your learning progress.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _savingProgress = false;
        _statusIsError = true;
        _statusMsg = e.toString();
      });
    }
  }

  Future<void> _askMentor(String promptText) async {
    final q = promptText.trim();
    if (q.isEmpty) return;
    final auth = context.read<AuthService>();
    await _mentorSub?.cancel();
    if (!mounted) return;
    setState(() {
      _askingMentor = true;
      _mentorReply = '';
    });
    final svc = SkillsService(ApiClient(auth));
    final title = _readableLessonTitle(widget.lessonId);
    final stream = svc.streamMentorHint(
      categoryId: widget.category.id,
      pathId: widget.path.id,
      lessonId: widget.lessonId,
      lessonTitle: title,
      learningGoal: 'Practice step ${widget.stepNumber} in ${widget.path.title}',
      runtimeType: widget.path.runtimeKind,
      message: q,
    );
    _mentorSub = stream.listen(
      (chunk) {
        if (!mounted) return;
        setState(() {
          if (chunk == '\x00RESET\x00') {
            _mentorReply = '';
          } else {
            _mentorReply += chunk;
          }
        });
      },
      onError: (e) {
        if (!mounted) return;
        setState(() {
          _askingMentor = false;
          _mentorReply = 'Mentor unavailable right now: $e';
        });
      },
      onDone: () {
        if (mounted) setState(() => _askingMentor = false);
      },
      cancelOnError: true,
    );
  }

  Future<void> _openWebLab() async {
    final uri = Uri.parse(
      'https://www.learningallied.world/skills/${widget.category.slug}/${widget.path.slug}',
    );
    try {
      final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!launched && mounted) {
        LAToast.show(context, 'Unable to open browser link', isError: true);
      }
    } catch (e) {
      if (mounted) LAToast.show(context, 'Unable to open link: $e', isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);
    final title = _readableLessonTitle(widget.lessonId);

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        title: Text('Step ${widget.stepNumber} · ${widget.category.shortName}'),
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
                  widget.path.title,
                  style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w600, color: c.accent),
                ),
                const SizedBox(height: 6),
                Text(
                  title,
                  style: TextStyle(fontSize: LATokens.fsXl, fontWeight: FontWeight.w700, color: c.text),
                ),
                const SizedBox(height: 8),
                Text(
                  'Explore the core concept, ask your Skills AI Mentor for guided hints, or open the interactive browser workspace to run live exercises.',
                  style: TextStyle(fontSize: LATokens.fsSm, color: c.textSecondary, height: 1.5),
                ),
                const SizedBox(height: LATokens.space4),
                Row(
                  children: [
                    Expanded(
                      child: LAButton(
                        text: _completed ? 'Completed ✓' : 'Complete Step',
                        loading: _savingProgress,
                        onPressed: _completed ? null : _markCompleted,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _openWebLab,
                        icon: const Icon(Icons.open_in_new_rounded, size: 17),
                        label: const Text('Interactive Lab'),
                      ),
                    ),
                  ],
                ),
                if (_statusMsg != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    _statusMsg!,
                    style: TextStyle(
                      fontSize: LATokens.fsXs,
                      color: _statusIsError ? c.red : c.green,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: LATokens.space4),
          const SectionHeader(
            icon: Icons.psychology_outlined,
            title: 'Skills AI Mentor',
          ),
          const SizedBox(height: LATokens.space2),
          LACard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                LAInput(
                  controller: _questionCtrl,
                  hint: 'Ask for an explanation, example, or guided hint...',
                  maxLines: 3,
                  minLines: 1,
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _askingMentor
                            ? null
                            : () => _askMentor('Explain $title simply with one practical example.'),
                        child: const Text('Explain Concept'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: LAButton(
                        text: 'Ask Mentor',
                        loading: _askingMentor,
                        onPressed: _askingMentor ? null : () => _askMentor(_questionCtrl.text),
                      ),
                    ),
                  ],
                ),
                if (_mentorReply.isNotEmpty) ...[
                  const SizedBox(height: LATokens.space3),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(LATokens.space3),
                    decoration: BoxDecoration(
                      color: c.surfaceElevated,
                      borderRadius: BorderRadius.circular(LATokens.radiusMd),
                      border: Border.all(color: c.border),
                    ),
                    child: MarkdownMathText(text: _mentorReply),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
