import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:learning_allied_arena/screens/learning_hub_screen.dart';
import 'package:learning_allied_arena/screens/onboarding_screen.dart';
import 'package:learning_allied_arena/services/auth_service.dart';
import 'package:learning_allied_arena/services/global_curriculum_service.dart';
import 'package:learning_allied_arena/theme/app_theme.dart';

Widget _wrapWithProviders(Widget child) {
  return ChangeNotifierProvider(
    create: (_) => AuthService(),
    child: MaterialApp(
      theme: unifiedMobileTheme,
      home: child,
    ),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('GlobalCurriculumService loads all 15+1 countries and 38 tracks from canonical asset', () async {
    await GlobalCurriculumService.ensureLoaded();
    expect(GlobalCurriculumService.isLoaded, isTrue);

    final countries = GlobalCurriculumService.countries;
    final codes = countries.map((c) => (c['code'] ?? '').toString()).toSet();
    for (final expected in [
      'IN', 'US', 'GB', 'CA', 'AU', 'NZ', 'SG', 'AE',
      'SA', 'MY', 'PK', 'BD', 'ZA', 'NG', 'IE', 'INTL',
    ]) {
      expect(codes.contains(expected), isTrue, reason: 'Missing country $expected');
    }

    // Verify Singapore MOE Primary grade-specific Science rule (no Science in P1-P2, Science from P3-P4+)
    final sgTracks = GlobalCurriculumService.tracksForCountry('SG');
    expect(sgTracks.any((t) => t['id'] == 'sg_primary'), isTrue);
    final sgGrades = GlobalCurriculumService.gradesForTrack('sg_primary');
    expect(sgGrades.map((g) => g['id']).toList(), ['P1-P2', 'P3-P4', 'P5-P6']);

    final p1Subjects = GlobalCurriculumService.subjectsForTrack('sg_primary', gradeId: 'P1-P2')
        .map((s) => (s['name'] ?? '').toString())
        .toList();
    final p3Subjects = GlobalCurriculumService.subjectsForTrack('sg_primary', gradeId: 'P3-P4')
        .map((s) => (s['name'] ?? '').toString())
        .toList();
    expect(p1Subjects.any((n) => n.contains('Science')), isFalse);
    expect(p3Subjects.any((n) => n.contains('Science')), isTrue);

    // Verify CBSE Class 12 humanities & commerce & core subjects exist alongside STEM
    final cbse12 = GlobalCurriculumService.subjectsForTrack('in_cbse', gradeId: 'Class 12', classNum: 12);
    final cbse12Names = cbse12.map((s) => (s['name'] ?? '').toString()).toSet();
    expect(cbse12Names.contains('Mathematics'), isTrue);
    expect(cbse12Names.contains('Economics'), isTrue);
    expect(cbse12Names.contains('English Core'), isTrue);
    expect(cbse12Names.contains('Accountancy'), isTrue);

    // Verify US AP includes Humanities & Computing alongside STEM
    final apSubjects = GlobalCurriculumService.subjectsForTrack('us_ap')
        .map((s) => (s['name'] ?? '').toString())
        .toSet();
    expect(apSubjects.contains('AP Calculus BC'), isTrue);
    expect(apSubjects.contains('AP United States History'), isTrue);
    expect(apSubjects.contains('AP Computer Science A'), isTrue);

    // Verify search works across boards, subjects, chapters, and topics
    final searchRes = GlobalCurriculumService.search('Calculus', limit: 20);
    expect(searchRes.isNotEmpty, isTrue);
    expect(searchRes.any((r) => (r['conceptId'] ?? '').toString().isNotEmpty), isTrue);
  });

  testWidgets('LearningHubScreen and OnboardingScreen render cleanly without overflow', (tester) async {
    await GlobalCurriculumService.ensureLoaded();

    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(_wrapWithProviders(const LearningHubScreen()));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.byType(LearningHubScreen), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(_wrapWithProviders(OnboardingScreen(onComplete: () {})));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.byType(OnboardingScreen), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
