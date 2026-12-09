import 'dart:async';
import 'api_client.dart';

class SkillPillarItem {
  final String id;
  final String name;
  final String tagline;

  const SkillPillarItem({
    required this.id,
    required this.name,
    required this.tagline,
  });

  factory SkillPillarItem.fromJson(Map<String, dynamic> j) => SkillPillarItem(
        id: (j['id'] ?? '').toString(),
        name: (j['name'] ?? '').toString(),
        tagline: (j['tagline'] ?? '').toString(),
      );
}

class SkillCategoryItem {
  final String id;
  final String slug;
  final String pillarId;
  final String name;
  final String shortName;
  final String tagline;
  final String studioName;

  const SkillCategoryItem({
    required this.id,
    required this.slug,
    required this.pillarId,
    required this.name,
    required this.shortName,
    required this.tagline,
    required this.studioName,
  });

  factory SkillCategoryItem.fromJson(Map<String, dynamic> j) => SkillCategoryItem(
        id: (j['id'] ?? '').toString(),
        slug: (j['slug'] ?? '').toString(),
        pillarId: (j['pillarId'] ?? '').toString(),
        name: (j['name'] ?? '').toString(),
        shortName: (j['shortName'] ?? '').toString(),
        tagline: (j['tagline'] ?? '').toString(),
        studioName: (j['studioName'] ?? '').toString(),
      );
}

class SkillPathItem {
  final String id;
  final String slug;
  final String categoryId;
  final String title;
  final String level;
  final double estimatedHours;
  final String runtimeKind;
  final List<String> lessonIds;

  const SkillPathItem({
    required this.id,
    required this.slug,
    required this.categoryId,
    required this.title,
    required this.level,
    required this.estimatedHours,
    required this.runtimeKind,
    required this.lessonIds,
  });

  factory SkillPathItem.fromJson(Map<String, dynamic> j) {
    final idsRaw = (j['lessonIds'] as List<dynamic>?) ?? const [];
    return SkillPathItem(
      id: (j['id'] ?? '').toString(),
      slug: (j['slug'] ?? '').toString(),
      categoryId: (j['categoryId'] ?? '').toString(),
      title: (j['title'] ?? '').toString(),
      level: (j['level'] ?? 'Beginner').toString(),
      estimatedHours: (j['estimatedHours'] is num)
          ? (j['estimatedHours'] as num).toDouble()
          : 2.0,
      runtimeKind: (j['runtimeType'] ?? 'web').toString(),
      lessonIds: idsRaw.map((e) => e.toString()).toList(),
    );
  }
}

class SkillPathProgressItem {
  final String categoryId;
  final String pathId;
  final List<String> completedLessonIds;
  final String? currentLessonId;
  final int xp;
  final int streakDays;

  const SkillPathProgressItem({
    required this.categoryId,
    required this.pathId,
    required this.completedLessonIds,
    this.currentLessonId,
    required this.xp,
    required this.streakDays,
  });

  factory SkillPathProgressItem.fromJson(Map<String, dynamic> j) {
    final rawIds = (j['completedLessonIds'] as List<dynamic>?) ?? const [];
    return SkillPathProgressItem(
      categoryId: (j['categoryId'] ?? 'programming').toString(),
      pathId: (j['pathId'] ?? '').toString(),
      completedLessonIds: rawIds.map((e) => e.toString()).toList(),
      currentLessonId: j['currentLessonId']?.toString(),
      xp: (j['xp'] is num) ? (j['xp'] as num).toInt() : 0,
      streakDays: (j['streakDays'] is num) ? (j['streakDays'] as num).toInt() : 0,
    );
  }
}

class SkillProjectItem {
  final String id;
  final String title;
  final String categoryId;
  final String runtimeKind;
  final String status;
  final int fileCount;
  final bool isPublicPortfolio;

  const SkillProjectItem({
    required this.id,
    required this.title,
    required this.categoryId,
    required this.runtimeKind,
    required this.status,
    required this.fileCount,
    required this.isPublicPortfolio,
  });

  factory SkillProjectItem.fromJson(Map<String, dynamic> j) => SkillProjectItem(
        id: (j['id'] ?? '').toString(),
        title: (j['title'] ?? 'Untitled Project').toString(),
        categoryId: (j['categoryId'] ?? 'programming').toString(),
        runtimeKind: (j['runtimeType'] ?? 'python').toString(),
        status: (j['status'] ?? 'active').toString(),
        fileCount: (j['fileCount'] is num) ? (j['fileCount'] as num).toInt() : 0,
        isPublicPortfolio: j['isPublicPortfolio'] == true,
      );
}

class SkillsCatalogData {
  final List<SkillPillarItem> pillars;
  final List<SkillCategoryItem> categories;
  final List<SkillPathItem> paths;

  const SkillsCatalogData({
    required this.pillars,
    required this.categories,
    required this.paths,
  });
}

class SkillsService {
  final ApiClient api;

  SkillsService(this.api);

  static const SkillsCatalogData fallbackCatalog = SkillsCatalogData(
    pillars: [
      SkillPillarItem(id: 'build', name: 'Build & Engineer', tagline: 'Software, AI, Data & Security'),
      SkillPillarItem(id: 'ai-systems', name: 'AI Fluency & Systems', tagline: 'Prompt Engineering & Automation'),
      SkillPillarItem(id: 'design', name: 'Design & Create', tagline: 'UI/UX, Graphic Design & Video'),
      SkillPillarItem(id: 'growth', name: 'Grow & Launch', tagline: 'SEO, Marketing & Entrepreneurship'),
    ],
    categories: [
      SkillCategoryItem(id: 'programming', slug: 'programming', pillarId: 'build', name: 'Programming & Software Development', shortName: 'Programming', tagline: 'HTML, CSS, JavaScript, Python & interactive software building.', studioName: 'Code Studio'),
      SkillCategoryItem(id: 'artificial-intelligence', slug: 'artificial-intelligence', pillarId: 'build', name: 'Artificial Intelligence & Machine Learning', shortName: 'AI & ML', tagline: 'AI fundamentals, ML workflows, generative AI & AI APIs.', studioName: 'AI & ML Lab'),
      SkillCategoryItem(id: 'data-science', slug: 'data-science', pillarId: 'build', name: 'Data Science & Analytics', shortName: 'Data Science', tagline: 'Data cleaning, analytical grouping & outlier detection.', studioName: 'Data Lab'),
      SkillCategoryItem(id: 'cybersecurity', slug: 'cybersecurity', pillarId: 'build', name: 'Cybersecurity', shortName: 'Cybersecurity', tagline: 'Defensive OWASP practices, safe URLs & password hygiene.', studioName: 'Security Lab'),
      SkillCategoryItem(id: 'ai-productivity', slug: 'ai-productivity', pillarId: 'ai-systems', name: 'AI Productivity & Prompt Engineering', shortName: 'AI Productivity', tagline: 'Structured prompting, schema validation & citation audits.', studioName: 'Prompt Lab'),
      SkillCategoryItem(id: 'no-code-automation', slug: 'no-code-automation', pillarId: 'ai-systems', name: 'No-Code Development & Automation', shortName: 'No-Code', tagline: 'Webhooks, conditional routers & resilient workflows.', studioName: 'Flow Studio'),
      SkillCategoryItem(id: 'ui-ux-design', slug: 'ui-ux-design', pillarId: 'design', name: 'Web Design & UI/UX', shortName: 'UI/UX Design', tagline: 'Design tokens, WCAG contrast & responsive components.', studioName: 'UI Token Lab'),
      SkillCategoryItem(id: 'graphic-design', slug: 'graphic-design', pillarId: 'design', name: 'Graphic Design & Digital Creativity', shortName: 'Graphic Design', tagline: 'Vector emblems, brand color boards & typography.', studioName: 'Design Canvas'),
      SkillCategoryItem(id: 'video-editing', slug: 'video-editing', pillarId: 'design', name: 'Video Editing & Content Creation', shortName: 'Video & Content', tagline: 'Storyboards, synced captions & edit pacing.', studioName: 'Timeline Studio'),
      SkillCategoryItem(id: 'digital-marketing', slug: 'digital-marketing', pillarId: 'growth', name: 'Digital Marketing & SEO', shortName: 'Marketing & SEO', tagline: 'SERP optimization, UTM tracking & conversion funnels.', studioName: 'SEO Simulator'),
      SkillCategoryItem(id: 'business-entrepreneurship', slug: 'business-entrepreneurship', pillarId: 'growth', name: 'Business & Entrepreneurship', shortName: 'Business', tagline: 'CAC/LTV unit economics, break-even margin & runway.', studioName: 'Venture Studio'),
    ],
    paths: [
      SkillPathItem(id: 'web-development', slug: 'web-development', categoryId: 'programming', title: 'Web Development Foundations: HTML, CSS & JS', level: 'Beginner', estimatedHours: 8, runtimeKind: 'web', lessonIds: ['web-html-structure', 'web-links-lists', 'web-forms-accessibility', 'web-box-model', 'web-flexbox-layout', 'web-responsive-grid', 'web-js-dom', 'web-js-events', 'web-capstone-tracker']),
      SkillPathItem(id: 'javascript-algorithms', slug: 'javascript-algorithms', categoryId: 'programming', title: 'JavaScript Problem Solving & Data Logic', level: 'Beginner to Intermediate', estimatedHours: 6, runtimeKind: 'javascript', lessonIds: ['js-functions-scope', 'js-arrays-map-filter', 'js-objects-destructuring', 'js-defensive-edge-cases', 'js-reduce-summaries', 'js-capstone-task-engine']),
      SkillPathItem(id: 'python', slug: 'python', categoryId: 'programming', title: 'Python Programming Fundamentals', level: 'Beginner', estimatedHours: 8, runtimeKind: 'python', lessonIds: ['py-variables-types', 'py-strings-formatting', 'py-conditions', 'py-for-loops', 'py-while-loops', 'py-functions', 'py-lists', 'py-dictionaries', 'py-capstone-analyzer']),
      SkillPathItem(id: 'sql-foundations', slug: 'sql-foundations', categoryId: 'data-science', title: 'SQL & Relational Data Querying', level: 'Beginner to Intermediate', estimatedHours: 5, runtimeKind: 'sql', lessonIds: ['sql-select-where', 'sql-order-limit', 'sql-groupby-aggregates', 'sql-inner-joins', 'sql-capstone-revenue-tier']),
      SkillPathItem(id: 'ai-ml-engineering', slug: 'ai-ml-engineering', categoryId: 'artificial-intelligence', title: 'Friendly Intro to How AI Works', level: 'Beginner', estimatedHours: 1, runtimeKind: 'python', lessonIds: ['ai-tokens', 'ai-cosine', 'ai-regression', 'ai-rag']),
      SkillPathItem(id: 'data-analytics-python', slug: 'data-analytics-python', categoryId: 'data-science', title: 'Everyday Data Science & Analytics', level: 'Beginner', estimatedHours: 1, runtimeKind: 'python', lessonIds: ['ds-csv-clean', 'ds-groupby', 'ds-joins', 'ds-outliers']),
      SkillPathItem(id: 'defensive-cybersecurity', slug: 'defensive-cybersecurity', categoryId: 'cybersecurity', title: 'Friendly Web Safety & Defense Basics', level: 'Beginner', estimatedHours: 1, runtimeKind: 'web', lessonIds: ['sec-xss-escape', 'sec-safe-url', 'sec-password-policy', 'sec-log-triage']),
      SkillPathItem(id: 'prompt-engineering-lab', slug: 'prompt-engineering-lab', categoryId: 'ai-productivity', title: 'Structured Prompt Engineering & Verification', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'web', lessonIds: ['aip-prompt-builder', 'aip-json-schema', 'aip-few-shot', 'aip-citation-audit']),
      SkillPathItem(id: 'workflow-automation-lab', slug: 'workflow-automation-lab', categoryId: 'no-code-automation', title: 'Visual Workflow & Webhook Automation Lab', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'web', lessonIds: ['nc-webhook-map', 'nc-router', 'nc-guardrails', 'nc-digest']),
      SkillPathItem(id: 'ui-ux-design-systems', slug: 'ui-ux-design-systems', categoryId: 'ui-ux-design', title: 'UI/UX Design Systems & Accessibility', level: 'Beginner', estimatedHours: 4, runtimeKind: 'web', lessonIds: ['ux-tokens', 'ux-contrast', 'ux-pricing', 'ux-a11y-modal']),
      SkillPathItem(id: 'graphic-design-svg-studio', slug: 'graphic-design-svg-studio', categoryId: 'graphic-design', title: 'SVG Vector Graphics & Brand Poster Canvas', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'web', lessonIds: ['gd-svg-grid', 'gd-palettes', 'gd-poster', 'gd-customizer']),
      SkillPathItem(id: 'video-storyboarding-motion', slug: 'video-storyboarding-motion', categoryId: 'video-editing', title: 'Interactive Storyboard, Captions & Motion Lab', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'web', lessonIds: ['vid-storyboard', 'vid-captions', 'vid-keyframes', 'vid-pacing']),
      SkillPathItem(id: 'seo-growth-analytics', slug: 'seo-growth-analytics', categoryId: 'digital-marketing', title: 'SEO, SERP Preview & Growth Funnel Studio', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'web', lessonIds: ['mkt-serp', 'mkt-heading-seo', 'mkt-utm', 'mkt-funnel']),
      SkillPathItem(id: 'startup-strategy-economics', slug: 'startup-strategy-economics', categoryId: 'business-entrepreneurship', title: 'Startup Unit Economics & Strategy Modeling', level: 'Beginner', estimatedHours: 3.5, runtimeKind: 'python', lessonIds: ['biz-cac-ltv', 'biz-margin', 'biz-runway', 'biz-cohort']),
    ],
  );

  Future<SkillsCatalogData> fetchCatalog() async {
    try {
      final res = await api.get('/api/skills/catalog', requireAuth: false);
      final pillars = ((res['pillars'] as List<dynamic>?) ?? const [])
          .map((e) => SkillPillarItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
      final categories = ((res['categories'] as List<dynamic>?) ?? const [])
          .map((e) => SkillCategoryItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
      final paths = ((res['paths'] as List<dynamic>?) ?? const [])
          .map((e) => SkillPathItem.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();

      if (categories.isNotEmpty && paths.isNotEmpty) {
        return SkillsCatalogData(pillars: pillars, categories: categories, paths: paths);
      }
    } catch (_) {
      // Fallback to local synchronized catalog cleanly
    }
    return fallbackCatalog;
  }

  Future<List<SkillPathProgressItem>> fetchAllProgress() async {
    final res = await api.get('/api/skills/progress');
    final list = (res['paths'] as List<dynamic>?) ?? const [];
    return list
        .map((e) => SkillPathProgressItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<SkillPathProgressItem> completeLesson({
    required String categoryId,
    required String pathId,
    required String lessonId,
  }) async {
    final res = await api.post('/api/skills/progress', {
      'action': 'complete_lesson',
      'categoryId': categoryId,
      'pathId': pathId,
      'lessonId': lessonId,
    });
    return SkillPathProgressItem.fromJson(
      Map<String, dynamic>.from(res['progress'] as Map),
    );
  }

  Future<List<SkillProjectItem>> fetchProjects() async {
    final res = await api.get('/api/skills/projects');
    final list = (res['projects'] as List<dynamic>?) ?? const [];
    return list
        .map((e) => SkillProjectItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<SkillProjectItem> setProjectStatus({
    required String projectId,
    required String status,
  }) async {
    final res = await api.post('/api/skills/projects', {
      'action': 'set_status',
      'projectId': projectId,
      'status': status,
    });
    return SkillProjectItem.fromJson(
      Map<String, dynamic>.from(res['project'] as Map),
    );
  }

  Future<SkillProjectItem> setPortfolioVisibility({
    required String projectId,
    required bool isPublicPortfolio,
    required bool explicitConsent,
  }) async {
    final res = await api.post('/api/skills/projects', {
      'action': 'set_portfolio_visibility',
      'projectId': projectId,
      'isPublicPortfolio': isPublicPortfolio,
      'explicitConsent': explicitConsent,
    });
    return SkillProjectItem.fromJson(
      Map<String, dynamic>.from(res['project'] as Map),
    );
  }

  Stream<String> streamMentorHint({
    required String categoryId,
    required String pathId,
    required String lessonId,
    required String lessonTitle,
    required String learningGoal,
    required String runtimeType,
    required String message,
    String mentorMode = 'hint',
  }) async* {
    await for (final ev in api.postSse('/api/skills/mentor', {
      'message': message,
      'history': const [],
      'context': {
        'categoryId': categoryId,
        'pathId': pathId,
        'lessonId': lessonId,
        'lessonTitle': lessonTitle,
        'learningGoal': learningGoal,
        'runtimeType': runtimeType,
        'mentorMode': mentorMode,
        'activeFile': {
          'path': 'practice.txt',
          'language': 'markdown',
          'content': learningGoal,
        },
        'projectManifest': const [],
      },
    })) {
      if (ev['error'] != null) {
        final err = ev['error'];
        final msg = err is Map ? (err['message'] ?? err.toString()).toString() : err.toString();
        throw ApiException(502, msg);
      }
      if (ev['provider_switch'] == true || ev['reset'] == true) {
        yield '\x00RESET\x00';
      }
      final choices = ev['choices'];
      if (choices is List && choices.isNotEmpty) {
        final delta = choices[0]['delta'];
        if (delta is Map && delta['content'] is String) {
          yield delta['content'] as String;
        }
      }
    }
  }
}
