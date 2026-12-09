import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/firestore_service.dart';
import '../services/global_curriculum_service.dart';
import '../services/learning_service.dart';
import '../theme/design_tokens.dart';
import '../widgets/app_components.dart';
import '../widgets/markdown_math_text.dart';
import 'chat_screen.dart';

class LearningHubScreen extends StatefulWidget {
  final String? initialConceptId;

  const LearningHubScreen({super.key, this.initialConceptId});

  @override
  State<LearningHubScreen> createState() => _LearningHubScreenState();
}

class _LearningHubScreenState extends State<LearningHubScreen> {
  static const _fallbackCountries = [
    {'code': 'IN', 'name': 'India', 'flag': '🇮🇳'},
    {'code': 'US', 'name': 'United States', 'flag': '🇺🇸'},
    {'code': 'GB', 'name': 'United Kingdom', 'flag': '🇬🇧'},
    {'code': 'CA', 'name': 'Canada', 'flag': '🇨🇦'},
    {'code': 'AU', 'name': 'Australia', 'flag': '🇦🇺'},
    {'code': 'NZ', 'name': 'New Zealand', 'flag': '🇳🇿'},
    {'code': 'SG', 'name': 'Singapore', 'flag': '🇸🇬'},
    {'code': 'AE', 'name': 'UAE', 'flag': '🇦🇪'},
    {'code': 'SA', 'name': 'Saudi Arabia', 'flag': '🇸🇦'},
    {'code': 'MY', 'name': 'Malaysia', 'flag': '🇲🇾'},
    {'code': 'PK', 'name': 'Pakistan', 'flag': '🇵🇰'},
    {'code': 'BD', 'name': 'Bangladesh', 'flag': '🇧🇩'},
    {'code': 'ZA', 'name': 'South Africa', 'flag': '🇿🇦'},
    {'code': 'NG', 'name': 'Nigeria', 'flag': '🇳🇬'},
    {'code': 'IE', 'name': 'Ireland', 'flag': '🇮🇪'},
    {'code': 'INTL', 'name': 'International (IB & Cambridge)', 'flag': '🌐'},
  ];

  static const _stages = [
    'Understand',
    'Explain',
    'Visualize',
    'Practice',
    'Evaluate',
    'Adapt',
    'Remember',
  ];

  static const _subjectCategories = [
    ('all', 'All'),
    ('stem', 'STEM'),
    ('sciences', 'Sciences'),
    ('mathematics', 'Mathematics'),
    ('languages', 'Languages'),
    ('humanities', 'Humanities'),
    ('business_economics', 'Business & Econ'),
    ('computing', 'Computing & IT'),
    ('arts_pe', 'Arts & PE'),
  ];

  final _searchCtrl = TextEditingController();
  final _subjectSearchCtrl = TextEditingController();
  final _chapterSearchCtrl = TextEditingController();
  final _answerCtrl = TextEditingController();

  bool _loading = true;
  String? _error;

  String _country = 'IN';
  String? _track;
  String? _trackLabel;
  String? _gradeId;
  String? _gradeLabel;
  int? _classNum;
  String? _subject;
  String? _conceptId;
  String? _subConceptId;
  String? _chapterName;

  String _subjectFilter = '';
  String _subjectCategory = 'all';
  String _chapterFilter = '';
  final Set<String> _expandedChapterIds = {};

  List<Map<String, dynamic>> _tracks = [];
  List<Map<String, dynamic>> _gradeOptions = [];
  List<Map<String, dynamic>> _subjects = [];
  List<Map<String, dynamic>> _chapters = [];
  List<Map<String, dynamic>> _searchResults = [];
  Map<String, dynamic>? _continueTopic;

  // Lesson & 6-stage state
  bool _inLesson = false;
  bool _loadingLesson = false;
  int _stageIndex = 0;
  Map<String, dynamic>? _chapterOutline;
  Map<String, dynamic>? _lesson;
  Map<String, dynamic>? _evaluation;
  bool _evaluating = false;
  String _strategy = 'step_by_step';

  @override
  void initState() {
    super.initState();
    if (widget.initialConceptId != null) {
      _loading = false;
      GlobalCurriculumService.ensureLoaded();
      _openConcept(widget.initialConceptId!, widget.initialConceptId!);
    } else {
      _loadInitial();
    }
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _subjectSearchCtrl.dispose();
    _chapterSearchCtrl.dispose();
    _answerCtrl.dispose();
    super.dispose();
  }

  LearningService get _svc => LearningService(ApiClient(context.read<AuthService>()));

  List<Map<String, dynamic>> get _countriesList {
    final loaded = GlobalCurriculumService.countries;
    return loaded.isNotEmpty ? loaded : _fallbackCountries;
  }

  Future<void> _loadInitial() async {
    final auth = context.read<AuthService>();
    setState(() {
      _loading = true;
      _error = null;
    });
    await GlobalCurriculumService.ensureLoaded();
    try {
      final uid = auth.user?.uid;
      if (uid != null) {
        final fs = FirestoreService(auth);
        final hubDoc = await fs.getDoc('users/$uid/learning/learningHub').catchError((_) => null);
        if (hubDoc != null && hubDoc['last'] is Map) {
          _continueTopic = Map<String, dynamic>.from(hubDoc['last'] as Map);
        }
        final prof = await fs.getDoc('users/$uid/learning/profile').catchError((_) => null);
        if (prof != null && prof['country'] != null) {
          _country = prof['country'].toString().toUpperCase();
        }
      }
      await _loadCatalog();
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  void _populateFromLocalFallback() {
    if (!GlobalCurriculumService.isLoaded) return;
    if (_track == null) {
      _tracks = GlobalCurriculumService.tracksForCountry(_country);
      _gradeOptions = [];
      _subjects = [];
      _chapters = [];
      return;
    }
    final localGrades = GlobalCurriculumService.gradesForTrack(_track!);
    if (localGrades.isNotEmpty && _gradeId == null && _classNum == null) {
      _gradeOptions = localGrades;
      _subjects = [];
      _chapters = [];
      return;
    }
    if (_subject == null) {
      _subjects = GlobalCurriculumService.subjectsForTrack(
        _track!,
        gradeId: _gradeId,
        classNum: _classNum,
      );
      _chapters = [];
      return;
    }
    _chapters = GlobalCurriculumService.chaptersForSubject(
      _track!,
      _subject!,
      gradeId: _gradeId,
      classNum: _classNum,
    );
  }

  Future<void> _loadCatalog() async {
    setState(() {
      _loading = true;
      _error = null;
      _searchResults = [];
    });
    await GlobalCurriculumService.ensureLoaded();

    try {
      final res = await _svc.fetchCatalog(
        countryCode: _country,
        track: _track,
        classNum: _classNum,
        gradeId: _gradeId,
        subject: _subject,
      );
      final catalog = (res['catalog'] as Map<String, dynamic>?) ?? {};
      final tracksRaw = (catalog['tracks'] as List<dynamic>?) ?? [];
      final gradeOptionsRaw = (catalog['gradeOptions'] as List<dynamic>?) ?? [];
      final classesRaw = (catalog['classes'] as List<dynamic>?) ?? [];
      final subjectsRaw = (catalog['subjects'] as List<dynamic>?) ?? [];
      final chaptersRaw = (catalog['chapters'] as List<dynamic>?) ?? [];

      if (!mounted) return;
      setState(() {
        if (tracksRaw.isNotEmpty) {
          _tracks = tracksRaw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        }
        if (gradeOptionsRaw.isNotEmpty) {
          _gradeOptions = gradeOptionsRaw
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        } else if (classesRaw.isNotEmpty) {
          _gradeOptions = classesRaw.map((e) {
            final numVal = e is num ? e.toInt() : int.tryParse(e.toString());
            return {
              'id': e.toString(),
              'label': numVal != null ? 'Class $numVal' : e.toString(),
              'shortLabel': numVal != null ? 'Class $numVal' : e.toString(),
              'numericGrade': numVal,
            };
          }).toList();
        } else {
          _gradeOptions = [];
        }

        _subjects = subjectsRaw.map((e) {
          if (e is Map) return Map<String, dynamic>.from(e);
          return <String, dynamic>{'name': e.toString(), 'category': 'stem', 'count': 1};
        }).where((m) => (m['name'] ?? '').toString().isNotEmpty).toList();

        _chapters = chaptersRaw.map((e) => Map<String, dynamic>.from(e as Map)).toList();

        // Supplement with local canonical asset if server returned empty for newly synced tracks
        if (_tracks.isEmpty || (_gradeOptions.isEmpty && _subjects.isEmpty && _chapters.isEmpty)) {
          _populateFromLocalFallback();
        }
        _loading = false;
      });
    } catch (e) {
      // Seamless fallback to bundled canonical curriculum catalog
      _populateFromLocalFallback();
      if (!mounted) return;
      setState(() {
        _error = (_tracks.isEmpty && _gradeOptions.isEmpty && _subjects.isEmpty && _chapters.isEmpty)
            ? e.toString()
            : null;
        _loading = false;
      });
    }
  }

  Future<void> _runGlobalSearch(String query) async {
    final q = query.trim();
    if (q.isEmpty) {
      setState(() => _searchResults = []);
      return;
    }
    setState(() => _loading = true);
    await GlobalCurriculumService.ensureLoaded();
    try {
      final res = await _svc.fetchCatalog(
        countryCode: _country,
        query: q,
        globalSearch: true,
        allCountries: true,
      );
      final raw = (res['searchResults'] as List<dynamic>?) ??
          (res['catalog']?['chapters'] as List<dynamic>?) ??
          [];
      if (!mounted) return;
      setState(() {
        _searchResults = raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        if (_searchResults.isEmpty) {
          _searchResults = GlobalCurriculumService.search(q);
        }
        _loading = false;
      });
    } catch (_) {
      final local = GlobalCurriculumService.search(q);
      if (!mounted) return;
      setState(() {
        _searchResults = local;
        _loading = false;
      });
    }
  }

  Future<void> _openConcept(
    String conceptId,
    String name, {
    String? subject,
    String? subConceptId,
  }) async {
    setState(() {
      _inLesson = true;
      _loadingLesson = true;
      _conceptId = conceptId;
      _subConceptId = subConceptId;
      _chapterName = name;
      if (subject != null) _subject = subject;
      _stageIndex = 0;
      _evaluation = null;
      _answerCtrl.clear();
    });

    try {
      final results = await Future.wait([
        _svc.fetchChapter(conceptId).catchError((_) => <String, dynamic>{}),
        _svc.fetchLesson(
          conceptId: conceptId,
          countryCode: _country,
          track: _track,
          classNum: _classNum,
          gradeId: _gradeId,
          subject: _subject,
          stageIndex: 0,
          subConceptId: subConceptId,
          strategy: _strategy,
        ),
      ]);

      final chRes = results[0];
      final lessonRes = results[1];

      if (!mounted) return;
      final auth = context.read<AuthService>();
      final uid = auth.user?.uid;
      if (uid != null) {
        final fs = FirestoreService(auth);
        final now = DateTime.now().toUtc().toIso8601String();
        fs.setDoc('users/$uid/learning/learningHub', {
          'last': {
            'conceptId': conceptId,
            'name': name,
            'subject': _subject ?? '',
            'countryCode': _country,
            'track': _track,
            'updatedAt': now,
          },
          'updatedAt': now,
        }).catchError((_) {});
      }

      if (!mounted) return;
      setState(() {
        _chapterOutline = chRes['chapter'] is Map
            ? Map<String, dynamic>.from(chRes['chapter'] as Map)
            : null;
        _lesson = lessonRes['lesson'] is Map
            ? Map<String, dynamic>.from(lessonRes['lesson'] as Map)
            : lessonRes;
        _loadingLesson = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _loadingLesson = false);
      LAToast.show(context, 'Failed to load lesson: $e', isError: true);
    }
  }

  Future<void> _loadStage(int idx, {String mode = 'start'}) async {
    if (_conceptId == null) return;
    setState(() {
      _stageIndex = idx;
      _loadingLesson = true;
      _evaluation = null;
    });
    try {
      final res = await _svc.fetchLesson(
        conceptId: _conceptId!,
        countryCode: _country,
        track: _track,
        classNum: _classNum,
        gradeId: _gradeId,
        subject: _subject,
        mode: mode,
        stageIndex: idx,
        subConceptId: _subConceptId,
        strategy: _strategy,
      );
      if (!mounted) return;
      setState(() {
        _lesson = res['lesson'] is Map
            ? Map<String, dynamic>.from(res['lesson'] as Map)
            : res;
        _loadingLesson = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _loadingLesson = false);
      LAToast.show(context, 'Failed to load stage: $e', isError: true);
    }
  }

  Future<void> _submitEvaluation(
    String question,
    String? cacheKey, {
    String? questionId,
  }) async {
    final ans = _answerCtrl.text.trim();
    if (ans.isEmpty || _conceptId == null) {
      LAToast.show(context, 'Enter your answer first', isError: true);
      return;
    }
    setState(() => _evaluating = true);
    try {
      final res = await _svc.evaluateAnswer(
        conceptId: _conceptId!,
        answer: ans,
        question: question,
        questionId: questionId,
        track: _track,
        classNum: _classNum,
        subject: _subject,
        subConceptId: _subConceptId,
        cacheKey: cacheKey,
      );
      if (!mounted) return;
      final evalMap = res['evaluation'] is Map
          ? Map<String, dynamic>.from(res['evaluation'] as Map)
          : res;
      setState(() {
        _evaluation = evalMap;
        _evaluating = false;
      });
      final verdict = (evalMap['verdict'] ?? '').toString().toUpperCase();
      final eventType = verdict == 'CORRECT'
          ? 'question_correct'
          : (verdict == 'INCORRECT' ? 'question_incorrect' : 'practice_attempted');
      _svc
          .emitLearningEvent(
            type: eventType,
            conceptId: _conceptId,
            subject: _subject,
            topic: _chapterName,
            source: 'study_session',
            questionId: questionId,
            payload: {'surface': 'learning_hub', 'verdict': verdict},
          )
          .catchError((_) => <String, dynamic>{});
    } catch (e) {
      if (!mounted) return;
      setState(() => _evaluating = false);
      LAToast.show(context, 'Evaluation error: $e', isError: true);
    }
  }

  void _navigateBackInCatalog() {
    if (_inLesson) {
      setState(() {
        _inLesson = false;
        _lesson = null;
        _evaluation = null;
        _subConceptId = null;
      });
      if (_tracks.isEmpty && _subjects.isEmpty && _chapters.isEmpty) {
        _loadInitial();
      }
      return;
    }
    if (_subject != null) {
      setState(() {
        _subject = null;
        _chapters = [];
        _chapterFilter = '';
        _chapterSearchCtrl.clear();
      });
      _loadCatalog();
    } else if (_gradeId != null || _classNum != null) {
      setState(() {
        _gradeId = null;
        _gradeLabel = null;
        _classNum = null;
        _subjects = [];
        _subjectFilter = '';
        _subjectCategory = 'all';
        _subjectSearchCtrl.clear();
      });
      _loadCatalog();
    } else if (_track != null) {
      setState(() {
        _track = null;
        _trackLabel = null;
        _gradeOptions = [];
        _subjects = [];
        _chapters = [];
        _subjectFilter = '';
        _subjectCategory = 'all';
      });
      _loadCatalog();
    }
  }

  bool _matchesCategory(Map<String, dynamic> subj) {
    if (_subjectCategory == 'all') return true;
    final lname = (subj['name'] ?? '').toString().toLowerCase();
    final sc = (subj['category'] ?? '').toString().toLowerCase();
    switch (_subjectCategory) {
      case 'sciences':
        return sc == 'sciences' || RegExp(r'phys|chem|bio|sci|env|earth').hasMatch(lname);
      case 'mathematics':
        return sc == 'mathematics' || RegExp(r'math|calc|alg|stat|geom').hasMatch(lname);
      case 'languages':
        return sc == 'languages' || RegExp(r'eng|hindi|marathi|urdu|bangla|arabic|french|spanish|gaeilge|bahasa|language|literature|mother tongue').hasMatch(lname);
      case 'humanities':
        return sc == 'humanities' || RegExp(r'hist|geog|pol|civ|gov|psych|sociol|relig|islamic|social|pakistan|bangladesh').hasMatch(lname);
      case 'business_economics':
        return sc == 'business_economics' || RegExp(r'econ|account|bus|comm|financ|perakaunan|ocm|secretarial').hasMatch(lname);
      case 'computing':
        return sc == 'computing' || RegExp(r'comput|informat|ict|digital|software|cyber|csa|csp').hasMatch(lname);
      case 'arts_pe':
        return sc == 'arts' || sc == 'health_pe' || RegExp(r'art|music|drama|physical ed|pdhpe|kinesiology|life orientation|hpe').hasMatch(lname);
      case 'stem':
        return sc == 'stem' || sc == 'sciences' || sc == 'mathematics' || sc == 'computing';
      default:
        return true;
    }
  }

  IconData _subjectIcon(String name) {
    final l = name.toLowerCase();
    if (RegExp(r'phys|fizik').hasMatch(l)) return Icons.bolt_rounded;
    if (RegExp(r'calc|math|matematik|stat').hasMatch(l)) return Icons.functions_rounded;
    if (RegExp(r'chem|kimia').hasMatch(l)) return Icons.science_outlined;
    if (RegExp(r'bio|life|anatomy').hasMatch(l)) return Icons.biotech_outlined;
    if (RegExp(r'comput|informat|ict|digital|software|sains komputer').hasMatch(l)) return Icons.computer_rounded;
    if (RegExp(r'account|econ|bus|comm|financ|perakaunan|ocm').hasMatch(l)) return Icons.analytics_outlined;
    if (RegExp(r'eng|hindi|marathi|urdu|bangla|arabic|french|spanish|gaeilge|bahasa|language|literature').hasMatch(l)) return Icons.translate_rounded;
    if (RegExp(r'hist|pol|gov|civ|sejarah|social').hasMatch(l)) return Icons.account_balance_outlined;
    if (RegExp(r'geog|earth|env').hasMatch(l)) return Icons.public_rounded;
    if (RegExp(r'psych|sociol').hasMatch(l)) return Icons.psychology_outlined;
    if (RegExp(r'art|music|drama|design').hasMatch(l)) return Icons.palette_outlined;
    if (RegExp(r'physical|health|pe|pdhpe|kinesiology|life orientation').hasMatch(l)) return Icons.fitness_center_rounded;
    return Icons.menu_book_rounded;
  }

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);
    final canGoUp = _inLesson || _subject != null || _gradeId != null || _classNum != null || _track != null;

    return Scaffold(
      appBar: AppBar(
        leading: canGoUp
            ? IconButton(
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: _navigateBackInCatalog,
              )
            : null,
        title: Text(_inLesson ? (_chapterName ?? 'Lesson') : 'Learning Hub'),
        actions: [
          if (_inLesson && _conceptId != null)
            IconButton(
              tooltip: 'Ask AI Tutor',
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ChatScreen(
                      initialConceptId: _conceptId,
                      initialPrompt: 'Help me understand $_chapterName',
                    ),
                  ),
                );
              },
            ),
        ],
      ),
      body: _inLesson ? _buildLessonView(c) : _buildCatalogView(c),
    );
  }

  Widget _buildCatalogView(LAColors c) {
    final countries = _countriesList;
    final filteredSubjects = _subjects.where((s) {
      final q = _subjectFilter.trim().toLowerCase();
      final name = (s['name'] ?? '').toString().toLowerCase();
      final code = (s['code'] ?? '').toString().toLowerCase();
      final matchQuery = q.isEmpty || name.contains(q) || code.contains(q);
      return matchQuery && _matchesCategory(s);
    }).toList();

    final filteredChapters = _chapters.where((ch) {
      final q = _chapterFilter.trim().toLowerCase();
      if (q.isEmpty) return true;
      final name = (ch['name'] ?? ch['title'] ?? '').toString().toLowerCase();
      final topics = (ch['topics'] as List<dynamic>? ?? []);
      final topicHit = topics.any((t) =>
          t is Map && (t['title'] ?? '').toString().toLowerCase().contains(q));
      return name.contains(q) || topicHit;
    }).toList();

    return ListView(
      padding: LALayout.pagePadding(context, top: 8, bottom: 32),
      children: [
        // Global curriculum search across all countries, boards, subjects & topics
        LASearchField(
          controller: _searchCtrl,
          hint: 'Search 15 countries, boards, subjects & topics...',
          onSubmitted: _runGlobalSearch,
          onClear: () => setState(() => _searchResults = []),
        ),
        const SizedBox(height: LATokens.space3),

        // Country chips (15 countries + International IB/Cambridge)
        SizedBox(
          height: 38,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: countries.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (_, i) {
              final co = countries[i];
              final code = (co['code'] ?? '').toString();
              final name = (co['name'] ?? code).toString();
              final flag = (co['flag'] ?? '').toString();
              final selected = _country == code;
              return ChoiceChip(
                label: Text(flag.isNotEmpty ? '$flag $name' : name),
                selected: selected,
                onSelected: (_) {
                  setState(() {
                    _country = code;
                    _track = null;
                    _trackLabel = null;
                    _gradeId = null;
                    _gradeLabel = null;
                    _classNum = null;
                    _subject = null;
                    _chapters = [];
                    _subjects = [];
                    _gradeOptions = [];
                    _subjectFilter = '';
                    _subjectCategory = 'all';
                    _chapterFilter = '';
                  });
                  _loadCatalog();
                },
              );
            },
          ),
        ),
        const SizedBox(height: LATokens.space3),

        // Active breadcrumb indicator when drilling into Board -> Grade -> Subject
        if (_track != null && _searchResults.isEmpty) ...[
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                ActionChip(
                  avatar: const Icon(Icons.public_rounded, size: 15),
                  label: Text(_country),
                  onPressed: () {
                    setState(() {
                      _track = null;
                      _trackLabel = null;
                      _gradeId = null;
                      _gradeLabel = null;
                      _classNum = null;
                      _subject = null;
                      _chapters = [];
                    });
                    _loadCatalog();
                  },
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 4),
                  child: Icon(Icons.chevron_right_rounded, size: 16),
                ),
                ActionChip(
                  label: Text(_trackLabel ?? _track!),
                  onPressed: () {
                    setState(() {
                      _gradeId = null;
                      _gradeLabel = null;
                      _classNum = null;
                      _subject = null;
                      _chapters = [];
                    });
                    _loadCatalog();
                  },
                ),
                if (_gradeLabel != null || _classNum != null) ...[
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 4),
                    child: Icon(Icons.chevron_right_rounded, size: 16),
                  ),
                  ActionChip(
                    label: Text(_gradeLabel ?? 'Class $_classNum'),
                    onPressed: () {
                      setState(() {
                        _subject = null;
                        _chapters = [];
                      });
                      _loadCatalog();
                    },
                  ),
                ],
                if (_subject != null) ...[
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 4),
                    child: Icon(Icons.chevron_right_rounded, size: 16),
                  ),
                  Chip(label: Text(_subject!)),
                ],
              ],
            ),
          ),
          const SizedBox(height: LATokens.space3),
        ],

        // Continue card
        if (_continueTopic != null && _track == null && _searchResults.isEmpty) ...[
          LACard(
            onTap: () => _openConcept(
              (_continueTopic!['conceptId'] ?? '').toString(),
              (_continueTopic!['name'] ?? 'Continue').toString(),
              subject: _continueTopic!['subject']?.toString(),
            ),
            borderColor: c.cardSkyBorder,
            backgroundColor: c.cardSkyBg,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(Icons.play_circle_filled_rounded, size: 22, color: c.accent),
                const SizedBox(width: LATokens.space3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Continue learning', style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w600, color: c.accent)),
                      Text(
                        (_continueTopic!['name'] ?? '').toString(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: LATokens.fsBase, fontWeight: FontWeight.w600, color: c.text),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right_rounded, color: c.accent),
              ],
            ),
          ),
          const SizedBox(height: LATokens.space4),
        ],

        if (_loading)
          const Padding(
            padding: EdgeInsets.all(40),
            child: Center(child: CircularProgressIndicator()),
          )
        else if (_error != null)
          ErrorStateView(message: _error!, onRetry: _loadCatalog)
        else if (_searchResults.isNotEmpty) ...[
          SectionHeader(title: 'Search results (${_searchResults.length})'),
          const SizedBox(height: LATokens.space2),
          LAGroupedList(
            children: _searchResults.map((item) => _searchResultRow(c, item)).toList(),
          ),
        ] else if (_subject != null && _chapters.isNotEmpty) ...[
          SectionHeader(title: '$_subject (${filteredChapters.length})'),
          const SizedBox(height: LATokens.space2),
          LASearchField(
            controller: _chapterSearchCtrl,
            hint: 'Filter chapters or topics in $_subject...',
            onChanged: (v) => setState(() => _chapterFilter = v),
            onClear: () => setState(() {
              _chapterFilter = '';
              _chapterSearchCtrl.clear();
            }),
          ),
          const SizedBox(height: LATokens.space3),
          ...filteredChapters.map((ch) => _chapterCardWithTopics(c, ch)),
        ] else if (_subjects.isNotEmpty) ...[
          SectionHeader(title: 'Select a subject (${filteredSubjects.length})'),
          const SizedBox(height: LATokens.space2),
          LASearchField(
            controller: _subjectSearchCtrl,
            hint: 'Search subjects by name or code...',
            onChanged: (v) => setState(() => _subjectFilter = v),
            onClear: () => setState(() {
              _subjectFilter = '';
              _subjectSearchCtrl.clear();
            }),
          ),
          const SizedBox(height: LATokens.space2),
          SizedBox(
            height: 36,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: _subjectCategories.length,
              separatorBuilder: (_, __) => const SizedBox(width: 6),
              itemBuilder: (_, i) {
                final cat = _subjectCategories[i];
                final sel = _subjectCategory == cat.$1;
                return ChoiceChip(
                  label: Text(cat.$2),
                  selected: sel,
                  onSelected: (_) => setState(() => _subjectCategory = cat.$1),
                );
              },
            ),
          ),
          const SizedBox(height: LATokens.space3),
          if (filteredSubjects.isEmpty)
            EmptyStateView(
              icon: Icons.filter_list_off_rounded,
              title: 'No matching subjects',
              message: 'Try clearing your search or switching category filter.',
              actionLabel: 'Show all subjects',
              onAction: () => setState(() {
                _subjectFilter = '';
                _subjectCategory = 'all';
                _subjectSearchCtrl.clear();
              }),
            )
          else
            LAGroupedList(
              children: filteredSubjects.map((s) {
                final name = (s['name'] ?? '').toString();
                final code = (s['code'] ?? '').toString();
                final req = (s['requirement'] ?? '').toString();
                final stream = (s['stream'] ?? '').toString();
                final count = (s['count'] as num?)?.toInt() ?? 1;
                final reqLabel = req == 'mandatory'
                    ? 'Core'
                    : req == 'stream_core'
                        ? (stream.isNotEmpty ? stream : 'Stream Core')
                        : 'Elective';
                final subParts = <String>[
                  if (code.isNotEmpty) code,
                  reqLabel,
                  '$count ${count == 1 ? 'unit' : 'units'}',
                ];
                return LAListRow(
                  icon: _subjectIcon(name),
                  iconColor: c.accent,
                  title: name,
                  subtitle: subParts.join(' · '),
                  onTap: () {
                    setState(() {
                      _subject = name;
                      _chapterFilter = '';
                    });
                    _loadCatalog();
                  },
                );
              }).toList(),
            ),
        ] else if (_gradeOptions.isNotEmpty && _gradeId == null && _classNum == null) ...[
          const SectionHeader(title: 'Select year, grade, or level'),
          const SizedBox(height: LATokens.space2),
          LAGroupedList(
            children: _gradeOptions.map((g) {
              final id = (g['id'] ?? '').toString();
              final label = (g['label'] ?? g['shortLabel'] ?? id).toString();
              final stage = (g['stageName'] ?? '').toString();
              final subjCount = (g['subjectCount'] as num?)?.toInt();
              final numGrade = g['numericGrade'] is num ? (g['numericGrade'] as num).toInt() : null;
              final sub = [
                if (stage.isNotEmpty) stage,
                if (subjCount != null && subjCount > 0) '$subjCount subjects',
              ].join(' · ');
              return LAListRow(
                icon: Icons.layers_outlined,
                iconColor: c.accent,
                title: label,
                subtitle: sub.isNotEmpty ? sub : null,
                onTap: () {
                  setState(() {
                    _gradeId = id;
                    _gradeLabel = (g['shortLabel'] ?? label).toString();
                    _classNum = numGrade;
                    _subjectFilter = '';
                    _subjectCategory = 'all';
                  });
                  _loadCatalog();
                },
              );
            }).toList(),
          ),
        ] else ...[
          const SectionHeader(title: 'Choose your education board / curriculum'),
          const SizedBox(height: LATokens.space2),
          if (_tracks.isEmpty)
            EmptyStateView(
              icon: Icons.school_outlined,
              title: 'No boards loaded',
              message: 'Pull to refresh or try another country.',
              actionLabel: 'Retry',
              onAction: _loadCatalog,
            )
          else
            LAGroupedList(
              children: _tracks.map((t) {
                final id = (t['id'] ?? t['trackId'] ?? '').toString();
                final name = (t['name'] ?? t['label'] ?? id).toString();
                final short = (t['short'] ?? name).toString();
                final chCount = (t['chapterCount'] as num?)?.toInt();
                final desc = (t['description'] ?? t['notice'] ?? '').toString();
                final sub = chCount != null && chCount > 0
                    ? '$chCount+ units${desc.isNotEmpty ? ' · $desc' : ''}'
                    : desc;
                return LAListRow(
                  icon: Icons.auto_stories_outlined,
                  iconColor: c.accent,
                  title: name,
                  subtitle: sub.isNotEmpty ? sub : null,
                  onTap: () {
                    setState(() {
                      _track = id;
                      _trackLabel = short;
                      _gradeId = null;
                      _gradeLabel = null;
                      _classNum = null;
                      _subject = null;
                      _gradeOptions = [];
                      _subjects = [];
                      _chapters = [];
                    });
                    _loadCatalog();
                  },
                );
              }).toList(),
            ),
        ],
      ],
    );
  }

  Widget _searchResultRow(LAColors c, Map<String, dynamic> item) {
    final type = (item['type'] ?? 'chapter').toString();
    final title = (item['title'] ?? item['name'] ?? '').toString();
    final sub = (item['sub'] ?? item['subject'] ?? '').toString();

    return LAListRow(
      icon: type == 'subject'
          ? _subjectIcon(title)
          : type == 'topic'
              ? Icons.topic_outlined
              : Icons.menu_book_outlined,
      iconColor: c.accent,
      title: title,
      subtitle: sub.isNotEmpty ? sub : type.toUpperCase(),
      onTap: () {
        if (type == 'subject') {
          setState(() {
            if (item['countryCode'] != null) _country = item['countryCode'].toString();
            _track = item['trackId']?.toString();
            _gradeId = null;
            _classNum = null;
            _subject = (item['subject'] ?? title).toString();
            _searchResults = [];
          });
          _loadCatalog();
        } else {
          final id = (item['conceptId'] ?? item['id'] ?? '').toString();
          final subj = item['subject']?.toString();
          final subId = item['subConceptId']?.toString();
          if (item['countryCode'] != null) _country = item['countryCode'].toString();
          if (item['trackId'] != null) _track = item['trackId'].toString();
          _openConcept(id, title, subject: subj, subConceptId: subId);
        }
      },
    );
  }

  Widget _chapterCardWithTopics(LAColors c, Map<String, dynamic> ch) {
    final id = (ch['conceptId'] ?? ch['id'] ?? '').toString();
    final name = (ch['name'] ?? ch['title'] ?? ch['topic'] ?? id).toString();
    final numLabel = ch['number'] != null ? '${ch['number']}. ' : '';
    final diff = (ch['difficultyLabel'] ?? '').toString();
    final mins = (ch['estimatedMinutes'] as num?)?.toInt();
    final topics = (ch['topics'] as List<dynamic>?) ?? (ch['concepts'] as List<dynamic>?) ?? [];
    final isExpanded = _expandedChapterIds.contains(id);

    final metaParts = <String>[
      if (diff.isNotEmpty) diff,
      if (topics.isNotEmpty) '${topics.length} topics',
      if (mins != null) '$mins min',
    ];

    return Padding(
      padding: const EdgeInsets.only(bottom: LATokens.space2),
      child: LACard(
        padding: EdgeInsets.zero,
        child: Column(
          children: [
            InkWell(
              borderRadius: BorderRadius.circular(LATokens.radiusMd),
              onTap: () => _openConcept(id, name, subject: _subject),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '$numLabel$name',
                            style: TextStyle(fontSize: LATokens.fsBase, fontWeight: FontWeight.w600, color: c.text),
                          ),
                          if (metaParts.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              metaParts.join(' · '),
                              style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary),
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (topics.isNotEmpty)
                      IconButton(
                        tooltip: isExpanded ? 'Hide topics' : 'Show topics',
                        icon: Icon(
                          isExpanded ? Icons.expand_less_rounded : Icons.expand_more_rounded,
                          color: c.textSecondary,
                        ),
                        onPressed: () {
                          setState(() {
                            if (isExpanded) {
                              _expandedChapterIds.remove(id);
                            } else {
                              _expandedChapterIds.add(id);
                            }
                          });
                        },
                      ),
                    Icon(Icons.chevron_right_rounded, color: c.accent),
                  ],
                ),
              ),
            ),
            if (isExpanded && topics.isNotEmpty)
              Container(
                decoration: BoxDecoration(
                  color: c.surfaceElevated,
                  border: Border(top: BorderSide(color: c.borderSubtle)),
                  borderRadius: const BorderRadius.only(
                    bottomLeft: Radius.circular(LATokens.radiusMd),
                    bottomRight: Radius.circular(LATokens.radiusMd),
                  ),
                ),
                child: Column(
                  children: topics.asMap().entries.map((entry) {
                    final idx = entry.key;
                    final t = entry.value is Map ? Map<String, dynamic>.from(entry.value as Map) : <String, dynamic>{'title': entry.value.toString()};
                    final tId = (t['id'] ?? '').toString();
                    final tTitle = (t['title'] ?? t['name'] ?? 'Topic ${idx + 1}').toString();
                    return InkWell(
                      onTap: () => _openConcept(
                        id,
                        tTitle,
                        subject: _subject,
                        subConceptId: tId.isNotEmpty ? tId : null,
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                        child: Row(
                          children: [
                            Text(
                              '${idx + 1}.',
                              style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w700, color: c.accent),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                tTitle,
                                style: TextStyle(fontSize: LATokens.fsSm, color: c.text),
                              ),
                            ),
                            Text(
                              'Start →',
                              style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w600, color: c.accent),
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildLessonView(LAColors c) {
    final lesson = _lesson ?? {};
    final explanation = (lesson['explanation'] ??
            lesson['content'] ??
            lesson['intro'] ??
            lesson['summary'] ??
            lesson['coreIdea'] ??
            '')
        .toString();
    final keyIdea = (lesson['keyIdea'] ?? lesson['coreConcept'] ?? '').toString();
    final rawExample = lesson['workedExample'] ?? lesson['example'];
    final example = rawExample is Map
        ? [
            if (rawExample['problem'] != null) '**Problem:** ${rawExample['problem']}',
            if (rawExample['steps'] is List)
              ...(rawExample['steps'] as List).map((s) => '- $s'),
            if (rawExample['answer'] != null) '**Answer:** ${rawExample['answer']}',
          ].join('\n')
        : (rawExample ?? '').toString();
    final checkMap = lesson['check'] is Map ? lesson['check'] as Map : null;
    final checkQ = checkMap != null
        ? (checkMap['question'] ?? checkMap['prompt'] ?? '').toString()
        : (lesson['practiceQuestion'] ?? '').toString();
    final checkQId = (checkMap?['questionId'] ?? checkMap?['id'] ?? lesson['questionId'])?.toString();
    final cacheKey = lesson['cacheKey']?.toString();
    final subConcepts = (_chapterOutline?['concepts'] as List<dynamic>?) ??
        (_chapterOutline?['subConcepts'] as List<dynamic>?) ??
        [];

    return Column(
      children: [
        // 6-stage unified horizontal rail
        Container(
          height: 46,
          decoration: BoxDecoration(
            color: c.surface,
            border: Border(bottom: BorderSide(color: c.border)),
          ),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            itemCount: _stages.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (_, i) {
              final active = i == _stageIndex;
              return InkWell(
                borderRadius: BorderRadius.circular(LATokens.radiusFull),
                onTap: () => _loadStage(i),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                  decoration: BoxDecoration(
                    color: active ? c.accent : c.surfaceElevated,
                    borderRadius: BorderRadius.circular(LATokens.radiusFull),
                  ),
                  child: Text(
                    '${i + 1}. ${_stages[i]}',
                    style: TextStyle(
                      fontSize: LATokens.fsXs,
                      fontWeight: FontWeight.w600,
                      color: active ? Colors.white : c.textSecondary,
                    ),
                  ),
                ),
              );
            },
          ),
        ),

        Expanded(
          child: _loadingLesson
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  padding: const EdgeInsets.all(LATokens.space4),
                  children: [
                    // Teaching strategy bar
                    Row(
                      children: [
                        Text('Style:', style: TextStyle(fontSize: LATokens.fsXs, color: c.textMuted)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: Row(
                              children: [
                                ('step_by_step', 'Step-by-step'),
                                ('analogy', 'Analogy'),
                                ('visual', 'Visual'),
                                ('exam_focused', 'Exam focus'),
                              ].map((s) {
                                final sel = _strategy == s.$1;
                                return Padding(
                                  padding: const EdgeInsets.only(right: 6),
                                  child: ChoiceChip(
                                    label: Text(s.$2),
                                    selected: sel,
                                    onSelected: (_) {
                                      setState(() => _strategy = s.$1);
                                      _loadStage(_stageIndex, mode: 'reteach');
                                    },
                                  ),
                                );
                              }).toList(),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: LATokens.space3),

                    if (keyIdea.isNotEmpty) ...[
                      LACard(
                        backgroundColor: c.cardSkyBg,
                        borderColor: c.cardSkyBorder,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('KEY IDEA', style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w700, color: c.accent)),
                            const SizedBox(height: 6),
                            MarkdownMathText(text: keyIdea),
                          ],
                        ),
                      ),
                      const SizedBox(height: LATokens.space3),
                    ],

                    if (explanation.isNotEmpty) ...[
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: MarkdownMathText(
                          text: explanation,
                          baseStyle: LATypo.educational(c),
                        ),
                      ),
                      const SizedBox(height: LATokens.space4),
                    ],

                    if (lesson['sections'] is List && (lesson['sections'] as List).isNotEmpty) ...[
                      ...(lesson['sections'] as List).whereType<Map>().map((sec) {
                        final heading = (sec['heading'] ?? '').toString();
                        final body = (sec['body'] ?? '').toString();
                        final equation = (sec['equation'] ?? '').toString();
                        return Padding(
                          padding: const EdgeInsets.only(bottom: LATokens.space3),
                          child: LACard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (heading.isNotEmpty) ...[
                                  Text(heading, style: TextStyle(fontSize: LATokens.fsSm, fontWeight: FontWeight.w700, color: c.text)),
                                  const SizedBox(height: 6),
                                ],
                                if (body.isNotEmpty) MarkdownMathText(text: body),
                                if (equation.isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  MarkdownMathText(text: '\$\$$equation\$\$'),
                                ],
                              ],
                            ),
                          ),
                        );
                      }),
                    ],

                    if (example.isNotEmpty) ...[
                      LACard(
                        backgroundColor: c.cardLavenderBg,
                        borderColor: c.cardLavenderBorder,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Worked Example', style: TextStyle(fontSize: LATokens.fsSm, fontWeight: FontWeight.w700, color: c.lavender)),
                            const SizedBox(height: 8),
                            MarkdownMathText(text: example),
                          ],
                        ),
                      ),
                      const SizedBox(height: LATokens.space3),
                    ],

                    if (subConcepts.isNotEmpty) ...[
                      const SectionHeader(icon: Icons.account_tree_outlined, title: 'Chapter topics & concepts'),
                      const SizedBox(height: LATokens.space2),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: subConcepts.map((sc) {
                          final m = sc is Map ? sc : {'title': sc.toString()};
                          final label = (m['title'] ?? m['name'] ?? '').toString();
                          final scId = m['id']?.toString();
                          final selected = scId != null && scId == _subConceptId;
                          return ActionChip(
                            label: Text(label, style: TextStyle(fontSize: LATokens.fsXs, color: selected ? c.accent : c.text)),
                            onPressed: scId != null && _conceptId != null
                                ? () => _openConcept(_conceptId!, label, subject: _subject, subConceptId: scId)
                                : null,
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: LATokens.space3),
                    ],

                    if (checkQ.isNotEmpty) ...[
                      LACard(
                        backgroundColor: c.cardPeachBg,
                        borderColor: c.cardPeachBorder,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Icon(Icons.psychology_outlined, size: 18, color: c.peach),
                                const SizedBox(width: 6),
                                Text('Check your understanding', style: TextStyle(fontSize: LATokens.fsMd, fontWeight: FontWeight.w700, color: c.text)),
                              ],
                            ),
                            const SizedBox(height: 10),
                            MarkdownMathText(text: checkQ),
                            const SizedBox(height: 12),
                            LAInput(
                              controller: _answerCtrl,
                              hint: 'Explain your answer...',
                              minLines: 2,
                              maxLines: 4,
                            ),
                            const SizedBox(height: 10),
                            LAButton(
                              text: 'Check answer',
                              loading: _evaluating,
                              onPressed: () => _submitEvaluation(checkQ, cacheKey, questionId: checkQId),
                            ),
                            if (_evaluation != null) ...[
                              const SizedBox(height: 12),
                              _buildEvaluationFeedback(c, _evaluation!),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: LATokens.space4),
                    ],

                    Row(
                      children: [
                        if (_stageIndex > 0) ...[
                          Expanded(
                            child: LAButton(
                              text: 'Previous stage',
                              type: ButtonType.secondary,
                              onPressed: () => _loadStage(_stageIndex - 1),
                            ),
                          ),
                          const SizedBox(width: LATokens.space2),
                        ],
                        Expanded(
                          child: LAButton(
                            text: _stageIndex < _stages.length - 1
                                ? 'Next: ${_stages[_stageIndex + 1]}'
                                : 'Ask AI Tutor',
                            onPressed: () {
                              if (_stageIndex < _stages.length - 1) {
                                _loadStage(_stageIndex + 1);
                              } else {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => ChatScreen(
                                      initialConceptId: _conceptId,
                                      initialPrompt: 'Quiz me on $_chapterName',
                                    ),
                                  ),
                                );
                              }
                            },
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: MediaQuery.paddingOf(context).bottom + 76),
                  ],
                ),
        ),
      ],
    );
  }

  Widget _buildEvaluationFeedback(LAColors c, Map<String, dynamic> ev) {
    final verdict = (ev['verdict'] ?? '').toString().toUpperCase();
    final isCorrect = verdict == 'CORRECT';
    final isPartial = verdict == 'PARTIAL' || verdict == 'PARTIALLY_CORRECT';
    final color = isCorrect ? c.green : (isPartial ? c.amber : c.red);
    final feedback = (ev['feedback'] ?? ev['correctReasoning'] ?? '').toString();
    final whatWorked = ev['whatWorked'] is List ? (ev['whatWorked'] as List).join(', ') : (ev['whatWorked'] ?? '').toString();
    final missing = ev['missing'] is List ? (ev['missing'] as List).join(', ') : (ev['missing'] ?? '').toString();

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(LATokens.radiusMd),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            verdict.isEmpty ? 'Feedback' : verdict,
            style: TextStyle(fontSize: LATokens.fsXs, fontWeight: FontWeight.w700, color: color),
          ),
          if (feedback.isNotEmpty) ...[
            const SizedBox(height: 6),
            MarkdownMathText(text: feedback),
          ],
          if (whatWorked.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text('What worked: $whatWorked', style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary)),
          ],
          if (missing.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text('Missing: $missing', style: TextStyle(fontSize: LATokens.fsXs, color: c.textSecondary)),
          ],
        ],
      ),
    );
  }
}
