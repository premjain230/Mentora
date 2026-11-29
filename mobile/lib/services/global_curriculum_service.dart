import 'dart:convert';
import 'package:flutter/services.dart' show rootBundle;

/// Centralized offline-resilient curriculum catalog loader for Flutter.
/// Generated directly from the same canonical source of truth as the website
/// (`tools/sync-curriculum.mjs` -> `assets/curriculum_catalog.json`).
class GlobalCurriculumService {
  GlobalCurriculumService._();

  static Map<String, dynamic>? _raw;
  static List<Map<String, dynamic>> _countries = const [];
  static List<Map<String, dynamic>> _tracks = const [];
  static final Map<String, Map<String, dynamic>> _trackById = {};

  static bool get isLoaded => _raw != null;

  static Future<void> ensureLoaded() async {
    if (_raw != null) return;
    try {
      final text = await rootBundle.loadString('assets/curriculum_catalog.json');
      final decoded = jsonDecode(text);
      if (decoded is Map<String, dynamic>) {
        _raw = decoded;
        final cList = (decoded['countries'] as List<dynamic>?) ?? [];
        _countries = cList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();

        final tList = (decoded['tracks'] as List<dynamic>?) ?? [];
        _tracks = tList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();

        _trackById.clear();
        for (final t in _tracks) {
          final id = (t['id'] ?? '').toString();
          if (id.isNotEmpty) _trackById[id] = t;
          // Legacy aliases for India
          if (id == 'in_cbse') _trackById['cbse'] = t;
          if (id == 'in_maharashtra') _trackById['maharashtra'] = t;
          if (id == 'in_jee_main') _trackById['jee_main'] = t;
          if (id == 'in_jee_advanced') _trackById['jee_advanced'] = t;
          if (id == 'in_neet') _trackById['neet'] = t;
        }
      }
    } catch (_) {
      // Leave empty fallback if asset unavailable in isolated widget tests
    }
  }

  static List<Map<String, dynamic>> get countries => _countries;

  static List<Map<String, dynamic>> tracksForCountry(String countryCode) {
    final cc = countryCode.toUpperCase();
    return _tracks
        .where((t) => (t['countryCode'] ?? '').toString().toUpperCase() == cc)
        .map((t) {
          final subjs = (t['subjects'] as List<dynamic>?) ?? [];
          final chTotal = subjs.fold<int>(0, (acc, s) {
            if (s is Map) {
              return acc + ((s['count'] as num?)?.toInt() ?? ((s['chapters'] as List?)?.length ?? 0));
            }
            return acc;
          });
          return {
            'id': t['id'],
            'label': t['name'],
            'short': t['shortName'],
            'countryCode': t['countryCode'],
            'description': t['description'],
            'officialUrl': t['officialUrl'],
            'verificationStatus': t['verificationStatus'],
            'grades': (t['grades'] as List<dynamic>?)?.isNotEmpty == true,
            'gradeOptions': t['grades'] ?? [],
            'hierarchyTerminology': t['hierarchyTerminology'],
            'chapterCount': chTotal,
            'subjectCount': subjs.length,
          };
        })
        .toList();
  }

  static Map<String, dynamic>? getTrack(String? trackId) {
    if (trackId == null || trackId.isEmpty) return null;
    return _trackById[trackId.toLowerCase()];
  }

  static List<Map<String, dynamic>> gradesForTrack(String trackId) {
    final t = getTrack(trackId);
    if (t == null) return const [];
    final raw = (t['grades'] as List<dynamic>?) ?? [];
    final subjs = (t['subjects'] as List<dynamic>?) ?? [];
    return raw.whereType<Map>().map((g) {
      final m = Map<String, dynamic>.from(g);
      final gId = (m['id'] ?? '').toString().toLowerCase();
      final numG = m['numericGrade']?.toString();
      final count = subjs.where((s) {
        if (s is! Map) return false;
        final gIds = (s['gradeIds'] as List<dynamic>?)?.map((e) => e.toString().toLowerCase()).toList() ?? [];
        if (gIds.isEmpty) return true;
        return gIds.contains(gId) || (numG != null && gIds.contains(numG));
      }).length;
      m['subjectCount'] = count;
      return m;
    }).toList();
  }

  static List<Map<String, dynamic>> subjectsForTrack(String trackId, {String? gradeId, int? classNum}) {
    final t = getTrack(trackId);
    if (t == null) return const [];
    final raw = (t['subjects'] as List<dynamic>?) ?? [];
    final gLower = gradeId?.toLowerCase();
    final cStr = classNum?.toString();
    return raw.whereType<Map>().where((s) {
      final gIds = (s['gradeIds'] as List<dynamic>?)?.map((e) => e.toString().toLowerCase()).toList() ?? [];
      if (gIds.isEmpty) return true;
      if (gLower == null && cStr == null) return true;
      if (gLower != null && gIds.contains(gLower)) return true;
      if (cStr != null && gIds.contains(cStr)) return true;
      return false;
    }).map((s) {
      final m = Map<String, dynamic>.from(s);
      final chs = chaptersForSubject(trackId, (m['name'] ?? '').toString(), gradeId: gradeId, classNum: classNum);
      if (chs.isNotEmpty) m['count'] = chs.length;
      return m;
    }).toList();
  }

  static List<Map<String, dynamic>> chaptersForSubject(
    String trackId,
    String subjectName, {
    String? gradeId,
    int? classNum,
  }) {
    final t = getTrack(trackId);
    if (t == null) return const [];
    final subjs = (t['subjects'] as List<dynamic>?) ?? [];
    final sLower = subjectName.toLowerCase();
    final subj = subjs.whereType<Map>().firstWhere(
          (s) => (s['name'] ?? '').toString().toLowerCase() == sLower,
          orElse: () => <String, dynamic>{},
        );
    final rawChs = (subj['chapters'] as List<dynamic>?) ?? [];
    final gLower = gradeId?.toLowerCase();
    final cStr = classNum?.toString();

    final filtered = rawChs.whereType<Map>().where((c) {
      final gIds = (c['gradeIds'] as List<dynamic>?)?.map((e) => e.toString().toLowerCase()).toList() ?? [];
      if (gIds.isEmpty || (gLower == null && cStr == null)) return true;
      if (gLower != null && gIds.contains(gLower)) return true;
      if (cStr != null && gIds.contains(cStr)) return true;
      return false;
    }).map((c) => Map<String, dynamic>.from(c)).toList();

    return filtered.isNotEmpty ? filtered : rawChs.whereType<Map>().map((c) => Map<String, dynamic>.from(c)).toList();
  }

  static List<Map<String, dynamic>> search(String query, {String? countryCode, int limit = 30}) {
    final q = query.trim().toLowerCase();
    if (q.length < 2) return const [];
    final results = <Map<String, dynamic>>[];
    final ccFilter = countryCode?.toUpperCase();

    for (final t in _tracks) {
      final tcc = (t['countryCode'] ?? '').toString().toUpperCase();
      if (ccFilter != null && ccFilter != 'ALL' && tcc != ccFilter) continue;
      final tId = (t['id'] ?? '').toString();
      final tName = (t['shortName'] ?? t['name'] ?? tId).toString();

      for (final s in (t['subjects'] as List<dynamic>? ?? [])) {
        if (s is! Map) continue;
        final sName = (s['name'] ?? '').toString();
        final sCode = (s['code'] ?? '').toString();
        if (sName.toLowerCase().contains(q) || sCode.toLowerCase().contains(q)) {
          results.add({
            'type': 'subject',
            'id': '$tId.$sName',
            'title': sName,
            'name': sName,
            'subject': sName,
            'trackId': tId,
            'countryCode': tcc,
            'sub': '$tName · ${s['count'] ?? 1} units',
          });
        }
        for (final ch in (s['chapters'] as List<dynamic>? ?? [])) {
          if (ch is! Map) continue;
          final cName = (ch['name'] ?? '').toString();
          final cId = (ch['conceptId'] ?? '').toString();
          if (cName.toLowerCase().contains(q)) {
            results.add({
              'type': 'chapter',
              'id': cId,
              'conceptId': cId,
              'title': cName,
              'name': cName,
              'subject': sName,
              'trackId': tId,
              'countryCode': tcc,
              'sub': '$tName · $sName',
            });
          }
          for (final tp in (ch['topics'] as List<dynamic>? ?? [])) {
            if (tp is! Map) continue;
            final tpTitle = (tp['title'] ?? '').toString();
            if (tpTitle.toLowerCase().contains(q)) {
              results.add({
                'type': 'topic',
                'id': '$cId.${tp['id']}',
                'conceptId': cId,
                'subConceptId': tp['id'],
                'title': tpTitle,
                'name': tpTitle,
                'subject': sName,
                'trackId': tId,
                'countryCode': tcc,
                'sub': '$cName · $sName ($tName)',
              });
            }
          }
          if (results.length >= limit) return results.take(limit).toList();
        }
      }
    }
    return results.take(limit).toList();
  }
}
