import type { SkillPath } from "../types";

export const PYTHON_PATH: SkillPath = {
  id: "python",
  slug: "python",
  categoryId: "programming",
  title: "Python Programming Fundamentals",
  subtitle:
    "Learn Python from variables and loops to functions, data structures, and real problem-solving in a live browser Python runtime.",
  description:
    "Write and execute real Python 3 directly in your browser using WebAssembly. Build mental models for variables, conditionals, loops, functions, lists, and dictionaries with instant console feedback and an AI coding mentor.",
  level: "Beginner to Intermediate",
  estimatedHours: 8,
  runtimeType: "python",
  isLive: true,
  objectives: [
    "Store and transform numbers, strings, and booleans cleanly in Python.",
    "Control program flow using if/elif/else conditionals and for/while loops.",
    "Write reusable, testable functions with parameters and return values.",
    "Organize structured data using Python lists and dictionaries.",
  ],
  prerequisites: [
    "Zero prior programming experience needed.",
  ],
  modules: [
    {
      id: "py-mod-1",
      title: "Module 1: Variables, Types & Conditionals",
      level: "beginner",
      description:
        "Build solid foundations in Python syntax, arithmetic, f-strings, and decision logic.",
      lessonSlugs: [
        "variables-and-data-types",
        "strings-and-formatting",
        "conditions-and-boolean-logic",
      ],
    },
    {
      id: "py-mod-2",
      title: "Module 2: Loops & Reusable Functions",
      level: "beginner",
      description:
        "Automate repetitive tasks with loops and decompose problems into clean functions.",
      lessonSlugs: [
        "loops-and-iteration",
        "while-loops-and-accumulators",
        "functions-and-return-values",
      ],
    },
    {
      id: "py-mod-3",
      title: "Module 3: Lists, Dictionaries & Capstone",
      level: "intermediate",
      description:
        "Work with real collections of data and build a complete CLI grade/expense analyzer.",
      lessonSlugs: [
        "lists-and-slicing",
        "dictionaries-and-counting",
        "capstone-expense-analyzer",
      ],
    },
  ],
  lessons: [
    {
      id: "py-variables-types",
      slug: "variables-and-data-types",
      moduleId: "py-mod-1",
      moduleTitle: "Module 1: Variables, Types & Conditionals",
      level: "beginner",
      title: "Variables, Numbers & Output With print()",
      summary:
        "Create variables, perform arithmetic calculations, and inspect results in the Python console.",
      estimatedMinutes: 12,
      runtimeType: "python",
      objectives: [
        "Assign integers, floats, and strings to descriptive snake_case variables.",
        "Compute values using +, -, *, /, and // operators.",
      ],
      conceptCheck: {
        question: "What does `print(7 // 2)` output in Python 3?",
        options: ["3.5", "3", "4", "1"],
        correctIndex: 1,
        explanation: "`//` is floor (integer) division in Python, discarding the remainder (`7 // 2 == 3`). Use `/` for true decimal division (`3.5`).",
      },
      explanationBlocks: [
        {
          heading: "Variables are named labels for values",
          paragraphs: [
            "In Python, you create a variable simply by writing `name = value`. Python uses `snake_case` (lowercase words separated by underscores) for variable names. Unlike Java or C++, you don't need to declare types manually—Python infers whether a value is an `int` (whole number), `float` (decimal), `str` (text), or `bool` (True/False).",
          ],
          codeExample: {
            language: "python",
            title: "Calculating trip cost",
            code: `distance_km = 120
fuel_price_per_liter = 1.45
liters_used = 8.0
total_cost = liters_used * fuel_price_per_liter
print("Total cost:", total_cost)`,
          },
          tip: "Use `/` for true decimal division (`7 / 2 == 3.5`) and `//` for integer floor division (`7 // 2 == 3`).",
        },
      ],
      commonMistakes: [
        "Putting quotes around numbers (`'10'`) when you intend to do math with them.",
        "Adding spaces or hyphens in variable names (`total-cost` is invalid; use `total_cost`).",
      ],
      challengePrompt:
        "Define `hours_per_day = 2` and `days = 14`, compute `total_hours = hours_per_day * days`, and `print(total_hours)`.",
      hints: [
        "Multiply the two variables using `*`: `total_hours = hours_per_day * days`.",
        "Call `print(total_hours)` on the last line.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `# Define hours_per_day, days, and total_hours
hours_per_day = 2
days = 14
total_hours = 0  # TODO: fix calculation

print(total_hours)
`,
        },
      ],
      checks: [
        { id: "chk-var", label: "total_hours equals 28", type: "py_assert", pythonTest: "assert total_hours == 28, f'Expected 28, got {total_hours}'" },
        { id: "chk-out", label: "Console outputs 28", type: "py_stdout", pattern: "\\b28\\b" },
      ],
      faqs: [
        {
          q: "Does Python require semicolons at the end of lines?",
          a: "No! Python uses newlines and indentation rather than semicolons or curly braces.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-strings-formatting",
      slug: "strings-and-formatting",
      moduleId: "py-mod-1",
      moduleTitle: "Module 1: Variables, Types & Conditionals",
      level: "beginner",
      title: "Strings, Methods & Modern f-Strings",
      summary:
        "Clean text data using .strip(), .upper(), and f-strings to format readable output.",
      estimatedMinutes: 14,
      runtimeType: "python",
      objectives: [
        "Interpolate variables cleanly using `f\"...{var}...\"`.",
        "Clean messy whitespace with `.strip()` and `.title()`.",
      ],
      conceptCheck: {
        question: "What does `\"  ada  \".strip().upper()` return?",
        options: ["\"  ADA  \"", "\"ADA\"", "\"Ada\"", "\"ada\""],
        correctIndex: 1,
        explanation: "`.strip()` removes leading/trailing spaces first (`\"ada\"`), then `.upper()` converts every letter to uppercase (`\"ADA\"`).",
      },
      explanationBlocks: [
        {
          heading: "Formatting strings cleanly with f-strings",
          paragraphs: [
            "Python f-strings (`f\"Hello, {name}!\"`) let you embed expressions directly inside strings without awkward `+ str(...)` concatenation. String methods like `.strip()` remove extra spaces at the start and end of user input.",
          ],
          codeExample: {
            language: "python",
            title: "Cleaning and formatting user input",
            code: `raw_name = "  ada lovelace  "
clean_name = raw_name.strip().title()
print(f"Welcome, {clean_name}!")`,
          },
        },
        {
          heading: "Chaining string methods and formatting numbers",
          paragraphs: [
            "Because Python strings are immutable, methods like `.strip()`, `.lower()`, `.upper()`, and `.replace()` always return a new string rather than modifying the original in place. You can chain multiple methods together in one readable expression, such as `email.strip().lower()`, to normalize messy form data before storing or comparing it.",
            "Inside an f-string, you can also add format specifiers after a colon to control decimal precision, alignment, and thousand separators. For example, `f\"{price:.2f}\"` formats a float to exactly two decimal places, which is essential when printing currency totals, percentages, or scientific measurements.",
          ],
          codeExample: {
            language: "python",
            title: "Formatting prices and normalizing text",
            code: `item = "  notebook  ".strip().title()
price = 4.5
print(f"{item}: \${price:.2f}")`,
          },
        },
        {
          heading: "Splitting, joining, and checking substrings",
          paragraphs: [
            "Real-world text often arrives as comma-separated values or multi-word sentences. Use `.split()` to break a string into a list of words (or `.split(\",\")` to split on a delimiter), and `\" \".join(words)` to reassemble a list back into a clean string.",
            "To test whether a keyword or prefix appears inside text without crashing on missing matches, use the `in` operator (`\"@\" in email`) or `.startswith()` / `.endswith()`. Combine `.strip().lower()` first so comparisons are case-insensitive.",
          ],
          codeExample: {
            language: "python",
            title: "Splitting CSV tags and rejoining cleanly",
            code: `raw_tags = "python, sql ,  ai "
tags = [t.strip().upper() for t in raw_tags.split(",")]
print(" | ".join(tags))`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting the `f` prefix before the opening quote, causing `{variable}` to print literally.",
        "Calling `.strip()` without reassigning the result—strings are immutable, so `name.strip()` alone leaves `name` unchanged.",
      ],
      challengePrompt:
        "Clean `raw_city = '  tokyo  '` using `.strip().title()` into `city`, then print `f'Exploring {city}!'`.",
      hints: [
        "Chain methods: `city = raw_city.strip().title()`.",
        "Use `print(f\"Exploring {city}!\")`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `raw_city = "  tokyo  "
city = ""  # TODO: strip whitespace and convert to Title Case

# TODO: print "Exploring Tokyo!" using an f-string
`,
        },
      ],
      checks: [
        { id: "chk-city", label: "city equals 'Tokyo'", type: "py_assert", pythonTest: "assert city == 'Tokyo'" },
        { id: "chk-print", label: "Output prints 'Exploring Tokyo!'", type: "py_stdout", pattern: "Exploring Tokyo!" },
      ],
      faqs: [
        {
          q: "Does `.strip()` modify the original string?",
          a: "No—Python strings are immutable, so `.strip()` returns a brand new cleaned string.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-conditions",
      slug: "conditions-and-boolean-logic",
      moduleId: "py-mod-1",
      moduleTitle: "Module 1: Variables, Types & Conditionals",
      level: "beginner",
      title: "Conditionals (if / elif / else) & Comparisons",
      summary:
        "Write branching logic using indentation, comparison operators, and boolean expressions.",
      estimatedMinutes: 16,
      runtimeType: "python",
      objectives: [
        "Branch execution accurately with `if`, `elif`, and `else`.",
        "Order threshold conditions from highest to lowest to prevent shadowed branches.",
      ],
      conceptCheck: {
        question: "If `x = 95`, why is putting `if x >= 70:` BEFORE `elif x >= 90:` a bug?",
        options: [
          "Python raises a SyntaxError",
          "95 satisfies `x >= 70`, so the `elif x >= 90` branch is never reached",
          "`elif` always runs after `if`",
          "It is not a bug; both branches run",
        ],
        correctIndex: 1,
        explanation: "An `if / elif / else` chain stops at the FIRST truthy condition. Always place stricter thresholds (`>= 90`) before broader ones (`>= 70`).",
      },
      explanationBlocks: [
        {
          heading: "Indentation defines code blocks",
          paragraphs: [
            "Python uses 4 spaces of indentation (after a `:`) to group statements inside an `if`, `elif`, or `else` block. Remember that `=` assigns a value, whereas `==` checks equality.",
            "When checking numeric ranges, order matters: check `score >= 90` *before* `score >= 70`, otherwise a score of 95 would match the first branch and exit early.",
          ],
          codeExample: {
            language: "python",
            title: "Ordered threshold check",
            code: `battery = 15
if battery >= 50:
    status = "Healthy"
elif battery >= 20:
    status = "Medium"
else:
    status = "Low"`,
          },
        },
      ],
      commonMistakes: [
        "Missing the colon `:` at the end of `if` or `else`.",
        "Using `=` instead of `==` inside a condition.",
      ],
      challengePrompt:
        "Write a function `classify_temp(temp_c)` that returns `'Freezing'` if `temp_c <= 0`, `'Mild'` if `temp_c < 25`, and `'Hot'` otherwise.",
      hints: [
        "Start with `if temp_c <= 0: return 'Freezing'`.",
        "Follow with `elif temp_c < 25: return 'Mild'` and `else: return 'Hot'`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def classify_temp(temp_c):
    # TODO: return "Freezing", "Mild", or "Hot"
    pass

print(classify_temp(-2))
print(classify_temp(18))
print(classify_temp(32))
`,
        },
      ],
      checks: [
        { id: "chk-fn", label: "classify_temp handles -2, 0, 18, 25, 32 accurately", type: "py_assert", pythonTest: "assert classify_temp(-2)=='Freezing' and classify_temp(0)=='Freezing' and classify_temp(18)=='Mild' and classify_temp(25)=='Hot' and classify_temp(32)=='Hot'" },
      ],
      faqs: [
        {
          q: "Can I combine conditions with `and` / `or`?",
          a: "Yes! Python uses readable English keywords `and`, `or`, and `not` instead of `&&` or `||`.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-for-loops",
      slug: "loops-and-iteration",
      moduleId: "py-mod-2",
      moduleTitle: "Module 2: Loops & Reusable Functions",
      level: "beginner",
      title: "For Loops, range() & Accumulation",
      summary:
        "Repeat actions reliably across sequences and numeric ranges without off-by-one bugs.",
      estimatedMinutes: 16,
      runtimeType: "python",
      objectives: [
        "Iterate over numbers with `range(start, stop)`.",
        "Compute running totals and counts using accumulator variables.",
      ],
      explanationBlocks: [
        {
          heading: "How range() boundaries work",
          paragraphs: [
            "`range(1, 6)` produces `1, 2, 3, 4, 5`—notice the start is **inclusive** and the stop is **exclusive**. That means `range(1, n + 1)` gives every integer from `1` through `n`.",
          ],
          codeExample: {
            language: "python",
            title: "Summing even numbers",
            code: `total = 0
for n in range(1, 11):
    if n % 2 == 0:
        total += n
print("Sum of evens:", total)`,
          },
        },
        {
          heading: "Accumulator pattern and step values",
          paragraphs: [
            "The accumulator pattern is one of the most common building blocks in programming: initialize a tracking variable such as `total = 0` or `count = 0` before the loop begins, update it inside the loop body when a condition holds, and read the final result after the loop finishes.",
            "You can also pass a third step argument to `range(start, stop, step)` to jump by twos, fives, or even count backward with a negative step like `range(10, 0, -1)`. Whenever you iterate over a list and need both the position and the value, prefer `enumerate(items)` over manual index counters.",
          ],
          codeExample: {
            language: "python",
            title: "Using step values and enumerate()",
            code: `for step in range(0, 11, 5):
    print("Checkpoint:", step)`,
          },
        },
        {
          heading: "Why Python for loops do not use i++ auto-increment",
          paragraphs: [
            "Developers coming from C, Java, or JavaScript often look for `for (i = 0; i < n; i++)` or `i++` auto-increment syntax in Python. Python intentionally omits `++` and `--` operators: instead, `for item in sequence` iterates directly over values, and `range(start, stop, step)` handles numeric increments cleanly.",
            "If you need both an auto-incrementing index and the element from a list, wrap the list in `enumerate(items, start=0)`. If you want to increment by 2, 5, or count down, pass the third `step` argument to `range(0, 10, 2)` or `range(10, 0, -1)`.",
          ],
          codeExample: {
            language: "python",
            title: "Auto-incrementing index with enumerate() and step",
            code: `topics = ["Variables", "Loops", "Functions"]
for idx, topic in enumerate(topics, start=1):
    print(f"{idx}. {topic}")`,
          },
        },
      ],
      commonMistakes: [
        "Off-by-one error: writing `range(1, n)` instead of `range(1, n + 1)` when `n` should be included.",
        "Resetting the accumulator (`total = 0`) *inside* the loop instead of before it.",
      ],
      challengePrompt:
        "Write a function `sum_multiples_of_three(limit)` that returns the sum of all numbers from `1` to `limit` (inclusive) that are divisible by `3` (`n % 3 == 0`).",
      hints: [
        "Initialize `total = 0` before `for n in range(1, limit + 1):`.",
        "Inside the loop, check `if n % 3 == 0: total += n`, then `return total` after the loop ends.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def sum_multiples_of_three(limit):
    total = 0
    # TODO: loop from 1 to limit inclusive and add multiples of 3
    return total

print(sum_multiples_of_three(10))
`,
        },
      ],
      checks: [
        { id: "chk-10", label: "sum_multiples_of_three(10) == 18", type: "py_assert", pythonTest: "assert sum_multiples_of_three(10) == 18" },
        { id: "chk-12", label: "sum_multiples_of_three(12) == 30 (inclusive)", type: "py_assert", pythonTest: "assert sum_multiples_of_three(12) == 30" },
      ],
      faqs: [
        {
          q: "What does `%` mean in Python?",
          a: "The modulo operator `%` returns the remainder after division (`9 % 3 == 0`, `10 % 3 == 1`).",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-while-loops",
      slug: "while-loops-and-accumulators",
      moduleId: "py-mod-2",
      moduleTitle: "Module 2: Loops & Reusable Functions",
      level: "beginner",
      title: "While Loops & Termination Conditions",
      summary:
        "Use while loops when the number of steps isn't known upfront—and guarantee loops always terminate.",
      estimatedMinutes: 16,
      runtimeType: "python",
      objectives: [
        "Write `while` loops that make progress toward an exit condition.",
        "Identify and prevent infinite loops.",
      ],
      explanationBlocks: [
        {
          heading: "Making progress every iteration",
          paragraphs: [
            "A `while` loop repeats as long as its condition stays `True`. Unlike `for` loops, you are responsible for updating the loop variable inside the body so the condition eventually becomes `False`.",
          ],
          codeExample: {
            language: "python",
            title: "Doubling until threshold",
            code: `steps = 0
value = 1
while value < 100:
    value *= 2
    steps += 1
print(steps, value)`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting to update the condition variable, creating an infinite loop.",
      ],
      challengePrompt:
        "Write `days_to_reach_goal(daily_save, target)` using a `while` loop that counts how many days it takes saving `daily_save` per day until `saved >= target`.",
      hints: [
        "Start with `saved = 0` and `days = 0`, and handle `daily_save <= 0` safely by returning `None` or `0`.",
        "While `saved < target`, add `daily_save` to `saved` and increment `days += 1`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def days_to_reach_goal(daily_save, target):
    if daily_save <= 0:
        return 0
    saved = 0
    days = 0
    # TODO: write while loop until saved >= target
    return days

print(days_to_reach_goal(15, 50))
`,
        },
      ],
      checks: [
        { id: "chk-days", label: "days_to_reach_goal(15, 50) == 4 and (10, 30) == 3", type: "py_assert", pythonTest: "assert days_to_reach_goal(15, 50) == 4 and days_to_reach_goal(10, 30) == 3 and days_to_reach_goal(25, 0) == 0" },
      ],
      faqs: [
        {
          q: "What happens if I accidentally write an infinite loop here?",
          a: "Learning Allied runs Python inside an isolated Web Worker with a 5-second timeout and Stop button, so your browser tab never locks up.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-functions",
      slug: "functions-and-return-values",
      moduleId: "py-mod-2",
      moduleTitle: "Module 2: Loops & Reusable Functions",
      level: "intermediate",
      title: "Functions, Parameters, Default Args & Return Values",
      summary:
        "Write clean, modular functions that return computed data rather than just printing it.",
      estimatedMinutes: 18,
      runtimeType: "python",
      objectives: [
        "Distinguish `return` (outputs data to callers) from `print` (writes text to console).",
        "Use default parameter values safely.",
      ],
      explanationBlocks: [
        {
          heading: "Why return matters more than print",
          paragraphs: [
            "Beginners often put `print(result)` inside a function instead of `return result`. A function that only prints returns `None`, so its answer cannot be reused in further calculations or tests.",
          ],
          codeExample: {
            language: "python",
            title: "Reusable price calculator",
            code: `def apply_discount(price, discount_pct=10):
    return round(price * (1 - discount_pct / 100), 2)

print(apply_discount(100))
print(apply_discount(100, 25))`,
          },
        },
      ],
      commonMistakes: [
        "Returning `None` implicitly by forgetting the `return` keyword.",
        "Using mutable objects like `[]` or `{}` as default parameter values.",
      ],
      challengePrompt:
        "Write `calculate_final_price(subtotal, tax_rate=0.08)` that returns `round(subtotal * (1 + tax_rate), 2)`.",
      hints: [
        "Set `tax_rate=0.08` in the `def` signature.",
        "Return `round(subtotal * (1 + tax_rate), 2)`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def calculate_final_price(subtotal, tax_rate=0.08):
    # TODO: return rounded subtotal plus tax
    pass

print(calculate_final_price(50))
print(calculate_final_price(50, 0.2))
`,
        },
      ],
      checks: [
        { id: "chk-default", label: "Default tax_rate works (50 -> 54.0)", type: "py_assert", pythonTest: "assert calculate_final_price(50) == 54.0" },
        { id: "chk-custom", label: "Custom tax_rate works (50, 0.2 -> 60.0)", type: "py_assert", pythonTest: "assert calculate_final_price(50, 0.2) == 60.0" },
      ],
      faqs: [
        {
          q: "Can a Python function return multiple values?",
          a: "Yes! Writing `return a, b` returns a tuple that callers can unpack with `x, y = my_func()`.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-lists",
      slug: "lists-and-slicing",
      moduleId: "py-mod-3",
      moduleTitle: "Module 3: Lists, Dictionaries & Capstone",
      level: "intermediate",
      title: "Python Lists, Indexing & Comprehensions",
      summary:
        "Store ordered sequences, slice sublists, and transform collections cleanly with list comprehensions.",
      estimatedMinutes: 18,
      runtimeType: "python",
      objectives: [
        "Access items from the start (`items[0]`) and end (`items[-1]`).",
        "Filter and transform lists cleanly using loops or comprehensions.",
      ],
      explanationBlocks: [
        {
          heading: "Working with ordered sequences",
          paragraphs: [
            "Python lists (`scores = [82, 91, 74]`) hold ordered collections. Index `0` is the first item and `-1` is the last. List comprehensions let you build a filtered list in one clear line: `[x for x in scores if x >= 80]`.",
          ],
          codeExample: {
            language: "python",
            title: "Filtering passing scores",
            code: `scores = [55, 82, 91, 64, 88]
passing = [s for s in scores if s >= 70]
print(passing)`,
          },
        },
        {
          heading: "Slicing sublists without mutating data",
          paragraphs: [
            "Python slicing uses the syntax `items[start:stop]` where `start` is inclusive and `stop` is exclusive. Omitting `start` (`items[:3]`) takes the first three elements, omitting `stop` (`items[2:]`) takes everything from index 2 onward, and `items[-2:]` grabs the last two elements safely.",
            "Slicing always returns a brand-new list copy, leaving the original sequence untouched. Combining slicing with list comprehensions lets you clean, transform, and filter datasets without accidental side effects.",
          ],
          codeExample: {
            language: "python",
            title: "Slicing top and recent items",
            code: `scores = [55, 82, 91, 64, 88]
first_two = scores[:2]
last_two = scores[-2:]
print(first_two, last_two)`,
          },
        },
        {
          heading: "Step slicing, reversing, and safe shallow copies",
          paragraphs: [
            "Just like `range()`, list slices accept an optional third `step` value: `items[start:stop:step]`. Using `items[::2]` selects every second item, while `items[::-1]` returns a reversed copy of the list without mutating the original.",
            "When you need a copy of a list before sorting or modifying it, use `copy = items[:]` or `items.copy()`. Assigning `alias = items` only creates another reference to the exact same list in memory.",
          ],
          codeExample: {
            language: "python",
            title: "Reversing and copying without side effects",
            code: `steps = ["plan", "build", "test"]
reversed_steps = steps[::-1]
print(steps, reversed_steps)`,
          },
        },
      ],
      commonMistakes: [
        "Mutating a list while looping directly over it, causing skipped elements.",
        "Writing `copy = items` instead of `copy = items[:]` and accidentally mutating the original list.",
      ],
      challengePrompt:
        "Write `positive_squares(numbers)` that returns a new list containing `n * n` for every strictly positive (`n > 0`) number in `numbers`.",
      hints: [
        "Use a list comprehension: `[n * n for n in numbers if n > 0]`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def positive_squares(numbers):
    # TODO: return squares of numbers > 0
    return []

print(positive_squares([-3, 0, 2, 5, -1]))
`,
        },
      ],
      checks: [
        { id: "chk-list", label: "positive_squares([-3, 0, 2, 5, -1]) == [4, 25]", type: "py_assert", pythonTest: "assert positive_squares([-3, 0, 2, 5, -1]) == [4, 25] and positive_squares([]) == []" },
      ],
      faqs: [
        {
          q: "When should I use a `for` loop instead of a list comprehension?",
          a: "If a transformation needs multiple nested conditions or side effects, a regular `for` loop is much easier to read.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-dictionaries",
      slug: "dictionaries-and-counting",
      moduleId: "py-mod-3",
      moduleTitle: "Module 3: Lists, Dictionaries & Capstone",
      level: "intermediate",
      title: "Dictionaries & Frequency Counting Patterns",
      summary:
        "Map keys to values in O(1) lookup time and aggregate categories using dict.get().",
      estimatedMinutes: 18,
      runtimeType: "python",
      objectives: [
        "Store and update key-value pairs safely using `.get(key, 0)`.",
        "Aggregate frequencies across a list of items.",
      ],
      explanationBlocks: [
        {
          heading: "Safe dictionary lookups with .get()",
          paragraphs: [
            "Accessing a missing key with `counts[word]` raises a `KeyError`. Using `counts.get(word, 0)` safely returns `0` if the key doesn't exist yet—making frequency counting clean and bug-free.",
          ],
          codeExample: {
            language: "python",
            title: "Counting tags",
            code: `tags = ["python", "sql", "python"]
counts = {}
for tag in tags:
    counts[tag] = counts.get(tag, 0) + 1
print(counts)`,
          },
        },
        {
          heading: "Iterating over keys, values, and items",
          paragraphs: [
            "Unlike lists, which look up elements by integer position, dictionaries map hashable keys to values in constant average time. Once you have built a frequency table or lookup map, you can iterate over `.keys()`, `.values()`, or `.items()` to unpack both the key and its value simultaneously.",
            "This pattern powers real-world tasks such as word frequency counters, gradebook averages, inventory trackers, and grouping records by category without nested loops.",
          ],
          codeExample: {
            language: "python",
            title: "Looping over dictionary items",
            code: `counts = {"python": 2, "sql": 1}
for topic, total in counts.items():
    print(f"{topic}: {total}")`,
          },
        },
        {
          heading: "Sorting frequency tables and grouping with setdefault()",
          paragraphs: [
            "Once you count items into a dictionary, you often want the top results first. Pass `counts.items()` to `sorted(..., key=lambda pair: pair[1], reverse=True)` to rank keys from highest count to lowest.",
            "When each key maps to a list rather than a number (for example, grouping students by grade), `groups.setdefault(grade, []).append(name)` initializes an empty list on the first sight of `grade` and appends immediately.",
          ],
          codeExample: {
            language: "python",
            title: "Ranking top frequencies",
            code: `counts = {"python": 5, "sql": 2, "ai": 8}
ranked = sorted(counts.items(), key=lambda x: x[1], reverse=True)
print(ranked)`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting `.get(k, 0)` and hitting `KeyError` on the first occurrence of a key.",
        "Checking `if value in my_dict:` expecting to search values—`in` checks dictionary keys, not values.",
      ],
      challengePrompt:
        "Write `count_words(words)` returning a dictionary mapping each lowercased word in `words` to how many times it appears.",
      hints: [
        "Normalize each word with `w = word.lower()`.",
        "Update with `freq[w] = freq.get(w, 0) + 1`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def count_words(words):
    freq = {}
    # TODO: count lowercased words
    return freq

print(count_words(["AI", "python", "ai", "Code", "python"]))
`,
        },
      ],
      checks: [
        { id: "chk-dict", label: "Counts case-insensitively", type: "py_assert", pythonTest: "assert count_words(['AI', 'python', 'ai']) == {'ai': 2, 'python': 1}" },
      ],
      faqs: [
        {
          q: "Can dictionary keys be anything?",
          a: "Dictionary keys must be immutable/hashable types like strings, numbers, or tuples—not lists or other dicts.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "py-capstone-analyzer",
      slug: "capstone-expense-analyzer",
      moduleId: "py-mod-3",
      moduleTitle: "Module 3: Lists, Dictionaries & Capstone",
      level: "intermediate",
      title: "Capstone Project: Multi-Category Expense Analyzer",
      summary:
        "Combine functions, lists, and dictionaries to summarize real transaction records and detect top spending categories.",
      estimatedMinutes: 25,
      runtimeType: "python",
      objectives: [
        "Aggregate structured records (`list[dict]`) into category totals.",
        "Compute grand total and highest-spend category cleanly.",
      ],
      explanationBlocks: [
        {
          heading: "Processing real JSON-style records in Python",
          paragraphs: [
            "APIs, CSV imports, and databases frequently hand Python a list of dictionaries—for example `[{'category': 'Cloud', 'amount': 24.5}, ...]`. Combining `.get()` aggregation with `max()` or a tracking loop lets you summarize any dataset in ~15 lines of clean Python.",
          ],
          codeExample: {
            language: "python",
            title: "Summarizing records",
            code: `def summarize(items):
    by_cat = {}
    for row in items:
        cat = row["category"]
        by_cat[cat] = round(by_cat.get(cat, 0) + row["amount"], 2)
    return by_cat`,
          },
        },
      ],
      commonMistakes: [
        "Not handling an empty `transactions` list cleanly.",
        "Floating-point precision drift when not rounding currency totals (`round(val, 2)`).",
      ],
      challengePrompt:
        "Complete `analyze_expenses(transactions)` to return a dict `{ 'total': float, 'by_category': dict, 'top_category': str | None }`.",
      hints: [
        "If `not transactions`, return `{'total': 0.0, 'by_category': {}, 'top_category': None}`.",
        "Accumulate `by_category[cat]` and `total`, then find `top_category = max(by_category, key=by_category.get)`.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `sample_transactions = [
    {"category": "Hosting", "amount": 20.0},
    {"category": "Books", "amount": 14.5},
    {"category": "Hosting", "amount": 12.5},
    {"category": "Tools", "amount": 9.0},
]

def analyze_expenses(transactions):
    if not transactions:
        return {"total": 0.0, "by_category": {}, "top_category": None}
    total = 0.0
    by_category = {}
    # TODO: populate total and by_category, then determine top_category
    top_category = None
    return {
        "total": round(total, 2),
        "by_category": by_category,
        "top_category": top_category,
    }

print(analyze_expenses(sample_transactions))
`,
        },
      ],
      checks: [
        {
          id: "chk-capstone",
          label: "Correctly computes total, by_category, and top_category",
          type: "py_assert",
          pythonTest: "res = analyze_expenses([{'category':'A','amount':10},{'category':'B','amount':25},{'category':'A','amount':5}]); assert res['total']==40.0 and res['by_category']=={'A':15.0,'B':25.0} and res['top_category']=='B'; assert analyze_expenses([])['top_category'] is None",
        },
      ],
      faqs: [
        {
          q: "What should I learn after Python Fundamentals?",
          a: "Continue into Data Science & Analytics (SQL + Pandas) or AI & Machine Learning APIs, or open Code Studio to build your own Python project.",
        },
      ],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [
    {
      q: "Is Python executed on a real Python interpreter?",
      a: "Yes—your code runs in a genuine CPython interpreter compiled to WebAssembly (Pyodide) inside an isolated browser Web Worker.",
    },
    {
      q: "Is Python execution free on Learning Allied?",
      a: "Yes. Browser-based Python execution is completely free with no paywall blocking lessons or practice.",
    },
  ],
  updatedAt: "2026-12-03",
};
