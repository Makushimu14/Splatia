import sys
from pathlib import Path

from splatia_cloud.adapters.reconstruction.commands import LineSplitter, SubprocessRunner


def test_runs_a_program_and_appends_its_output_to_the_log(tmp_path: Path) -> None:
    log = tmp_path / "logs" / "run.log"
    runner = SubprocessRunner()
    assert runner.run([sys.executable, "-c", "print('hello')"], log) == 0
    code = runner.run(
        [sys.executable, "-c", "import sys; print('oops', file=sys.stderr); sys.exit(4)"], log
    )
    assert code == 4
    text = log.read_text(encoding="utf-8")
    assert "hello" in text
    assert "oops" in text
    assert "[exit code 4]" in text


def test_runs_in_the_given_folder(tmp_path: Path) -> None:
    log = tmp_path / "run.log"
    SubprocessRunner().run(
        [sys.executable, "-c", "import os; print(os.getcwd())"], log, cwd=tmp_path
    )
    assert str(tmp_path) in log.read_text(encoding="utf-8")


def test_reports_output_lines_as_they_come_including_progress_bars(tmp_path: Path) -> None:
    script = (
        "import sys, time\n"
        "for p in (10, 50, 100):\n"
        "    sys.stderr.write(f'\\rTraining progress: {p}%')\n"
        "    sys.stderr.flush(); time.sleep(0.05)\n"
        "print()\n"
        "print('done')\n"
    )
    lines: list[str] = []
    code = SubprocessRunner().run(
        [sys.executable, "-c", script], tmp_path / "log", on_output=lines.append
    )
    assert code == 0
    assert lines == [
        "Training progress: 10%",
        "Training progress: 50%",
        "Training progress: 100%",
        "done",
    ]


def test_line_splitter_handles_chunks_cut_anywhere() -> None:
    lines: list[str] = []
    splitter = LineSplitter(lines.append)
    for chunk in ("ab", "c\r\nde", "f\rgh", "i\n", "", "tail"):
        splitter.feed(chunk)
    splitter.close()
    assert lines == ["abc", "def", "ghi", "tail"]
