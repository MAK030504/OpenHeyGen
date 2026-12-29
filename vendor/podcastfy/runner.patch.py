"""Install the text generator with an injected chain and no remote prompt loader."""

import hashlib
import shutil
import sys
import sysconfig
from pathlib import Path

if sys.prefix == sys.base_prefix or sys.version_info < (3, 11):
    raise RuntimeError("Use a dedicated Python 3.11+ environment.")

root = Path(__file__).resolve().parent
source = (root / "podcastfy/content_generator.py").read_text(encoding="utf-8")
if hashlib.sha256(source.encode()).hexdigest() != "231fe718b90780911b28815d7aebbf11ec3ac9bfa4b88cc622a6bda7845d8dba":
    raise ValueError("Podcastfy source changed. Review the adapter before updating.")


def replace(start, end, replacement):
    global source
    left = source.index(start)
    right = source.index(end, left)
    source = source[:left] + replacement + source[right:]


# Drop optional providers, YAML, environment loading and Hub access. Keep both
# generation strategies, their cleaners and generate_qa_content from upstream.
replace("from langchain_community", "class LongFormContentGenerator:", """
from abc import ABC, abstractmethod
import logging

logger = logging.getLogger(__name__)


""")
replace("    def _clean_transcript_response_DEPRECATED", "    def _fix_alternating_tags", "")
replace("class ContentGenerator:", "        # Initialize strategies", """class ContentGenerator:
    def __init__(self, chain, conversation_config):
        self.chain = self.llm = chain
        self.content_generator_config = {}
        self.config_conversation = conversation_config

""")
replace("    def __compose_prompt", "    def generate_qa_content", "")
replace("            # Setup chain", "            # Prepare parameters", """            if image_file_paths:
                raise ValueError("Only text input is supported.")
            image_path_keys = []

""")

package = Path(sysconfig.get_path("purelib")) / "podcastfy"
package.mkdir(mode=0o700)
(package / "__init__.py").touch()
(package / "content_generator.py").write_text(
    "# Modified by OpenHeyGen. See runner.patch.py for local changes.\n" + source,
    encoding="utf-8",
)
for filename in ("NOTICE", "LICENSE", "runner.patch.py"):
    shutil.copyfile(root / filename, package / filename)
