import 'dart:ui';

import 'package:flutter/material.dart';
import '../theme/design_tokens.dart';

class LearningAlliedNavItem {
  final IconData icon;
  final IconData activeIcon;
  final String label;

  const LearningAlliedNavItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
  });
}

const learningAlliedNavItems = [
  LearningAlliedNavItem(
    icon: Icons.home_outlined,
    activeIcon: Icons.home_rounded,
    label: 'Home',
  ),
  LearningAlliedNavItem(
    icon: Icons.school_outlined,
    activeIcon: Icons.school_rounded,
    label: 'Learn',
  ),
  LearningAlliedNavItem(
    icon: Icons.chat_bubble_outline_rounded,
    activeIcon: Icons.chat_bubble_rounded,
    label: 'Tutor',
  ),
  LearningAlliedNavItem(
    icon: Icons.shield_outlined,
    activeIcon: Icons.shield_rounded,
    label: 'Arena',
  ),
  LearningAlliedNavItem(
    icon: Icons.auto_awesome_outlined,
    activeIcon: Icons.auto_awesome_rounded,
    label: 'Skills',
  ),
];

/// Floating Liquid Glass navigation bar with real backdrop blur, specular
/// rim highlights, and a sliding refractive glass droplet indicator.
class LearningAlliedBottomNav extends StatefulWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;

  const LearningAlliedBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
  });

  @override
  State<LearningAlliedBottomNav> createState() =>
      _LearningAlliedBottomNavState();
}

class _LearningAlliedBottomNavState extends State<LearningAlliedBottomNav> {
  int? _pressedIndex;

  @override
  Widget build(BuildContext context) {
    final c = LAColors.of(context);
    final count = learningAlliedNavItems.length;
    final activeIndex = widget.currentIndex.clamp(0, count - 1);

    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(LATokens.radiusFull),
            boxShadow: const [
              BoxShadow(
                color: Color(0x1F0F172A),
                blurRadius: 28,
                offset: Offset(0, 12),
              ),
              BoxShadow(
                color: Color(0x140A7FF5),
                blurRadius: 14,
                offset: Offset(0, 4),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(LATokens.radiusFull),
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 28, sigmaY: 28),
              child: Container(
                height: 64,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(LATokens.radiusFull),
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.white.withValues(alpha: 0.74),
                      const Color(0xFFF1F7FF).withValues(alpha: 0.60),
                    ],
                  ),
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.88),
                    width: 1.2,
                  ),
                ),
                child: Stack(
                  children: [
                    // Specular top glass highlight sheen
                    Positioned(
                      top: 0,
                      left: 18,
                      right: 18,
                      height: 18,
                      child: IgnorePointer(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            borderRadius: const BorderRadius.vertical(
                              top: Radius.circular(LATokens.radiusFull),
                            ),
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [
                                Colors.white.withValues(alpha: 0.58),
                                Colors.white.withValues(alpha: 0.0),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(5),
                      child: LayoutBuilder(
                        builder: (context, constraints) {
                          final slotWidth = constraints.maxWidth / count;
                          return Stack(
                            children: [
                              // Sliding liquid-glass droplet lens
                              AnimatedPositioned(
                                duration: const Duration(milliseconds: 260),
                                curve: Curves.easeOutCubic,
                                left: activeIndex * slotWidth,
                                top: 0,
                                bottom: 0,
                                width: slotWidth,
                                child: AnimatedScale(
                                  duration: const Duration(milliseconds: 140),
                                  scale: _pressedIndex == activeIndex
                                      ? 0.96
                                      : 1.0,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(
                                        LATokens.radiusFull,
                                      ),
                                      gradient: LinearGradient(
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                        colors: [
                                          Colors.white.withValues(alpha: 0.94),
                                          const Color(0xFFEAF3FF)
                                              .withValues(alpha: 0.86),
                                        ],
                                      ),
                                      border: Border.all(
                                        color:
                                            Colors.white.withValues(alpha: 0.95),
                                        width: 1.1,
                                      ),
                                      boxShadow: const [
                                        BoxShadow(
                                          color: Color(0x1A0A7FF5),
                                          blurRadius: 12,
                                          offset: Offset(0, 3),
                                        ),
                                        BoxShadow(
                                          color: Color(0x100F172A),
                                          blurRadius: 5,
                                          offset: Offset(0, 1),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),

                              // Tab items
                              Row(
                                children: List.generate(count, (i) {
                                  final item = learningAlliedNavItems[i];
                                  final active = activeIndex == i;
                                  final pressed = _pressedIndex == i;

                                  return Expanded(
                                    child: Semantics(
                                      selected: active,
                                      button: true,
                                      label: item.label,
                                      child: GestureDetector(
                                        behavior: HitTestBehavior.opaque,
                                        onTapDown: (_) =>
                                            setState(() => _pressedIndex = i),
                                        onTapCancel: () =>
                                            setState(() => _pressedIndex = null),
                                        onTapUp: (_) =>
                                            setState(() => _pressedIndex = null),
                                        onTap: () => widget.onTap(i),
                                        child: AnimatedScale(
                                          duration:
                                              const Duration(milliseconds: 120),
                                          scale: pressed ? 0.93 : 1.0,
                                          child: SizedBox(
                                            height: double.infinity,
                                            child: Row(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.center,
                                              children: [
                                                Icon(
                                                  active
                                                      ? item.activeIcon
                                                      : item.icon,
                                                  size: 20,
                                                  color: active
                                                      ? c.accent
                                                      : const Color(0xFF475569),
                                                ),
                                                if (active) ...[
                                                  const SizedBox(width: 6),
                                                  Flexible(
                                                    child: Text(
                                                      item.label,
                                                      maxLines: 1,
                                                      overflow:
                                                          TextOverflow.ellipsis,
                                                      style: TextStyle(
                                                        fontSize: LATokens.fsXs,
                                                        fontWeight:
                                                            FontWeight.w700,
                                                        letterSpacing: -0.1,
                                                        color: c.text,
                                                      ),
                                                    ),
                                                  ),
                                                ],
                                              ],
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                                }),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
