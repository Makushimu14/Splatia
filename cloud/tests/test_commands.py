import sys
from pathlib import Path

from splatia_cloud.adapters.reconstruction.commands import SubprocessRunner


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
