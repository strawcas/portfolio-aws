"""Launcher shared by the local AgentCore SDK and the AWS runtime container."""

import os

from agent.entrypoint import app

if __name__ == "__main__":
    app.run(host=os.getenv("AGENTCORE_HOST", "127.0.0.1"), port=8080, log_level="info")
