import 'package:flutter_test/flutter_test.dart';
import 'package:learning_allied_arena/services/skills_service.dart';

void main() {
  test('SkillsService fallbackCatalog has 4 pillars, 11 categories, 14 paths, and 69 lessons', () {
    const cat = SkillsService.fallbackCatalog;
    expect(cat.pillars.length, 4);
    expect(cat.categories.length, 11);
    expect(cat.paths.length, 14);

    final totalLessons = cat.paths.fold<int>(0, (sum, p) => sum + p.lessonIds.length);
    expect(totalLessons, 69);

    final pathObj = SkillPathItem.fromJson({
      'id': 'python',
      'slug': 'python',
      'categoryId': 'programming',
      'title': 'Python',
      'level': 'Beginner',
      'estimatedHours': 8,
      'runtimeType': 'python',
      'lessonIds': ['py-variables-types'],
    });
    expect(pathObj.runtimeKind, 'python');
    expect(pathObj.lessonIds, ['py-variables-types']);

    final projObj = SkillProjectItem.fromJson({
      'id': 'skproj_1',
      'title': 'Demo',
      'categoryId': 'programming',
      'runtimeType': 'web',
      'status': 'completed',
      'fileCount': 3,
      'isPublicPortfolio': false,
    });
    expect(projObj.runtimeKind, 'web');
    expect(projObj.status, 'completed');
    expect(projObj.isPublicPortfolio, isFalse);
  });
}
