# Extends the AI-SDLC TypeScript QA image with the packages this project's code imports.
# The gate runs without network, so every package must be baked into the image (see the ai-sdlc README,
# "Choosing and using a stack" > Dependencies). Build from the project root:
#   docker build -t sdlc-qa-typescript qa-image
# then delete .specify/environment.md and run `ai-sdlc --init` so the agents see the package list.
# Note: the tag is shared by every TypeScript project on this machine.
FROM sdlc-qa-typescript
WORKDIR /
RUN npm install --save-exact --no-fund --no-audit --no-update-notifier \
        unpdf@2.2.3 \
        pdf-lib@1.17.1 \
        @openworkerai/harness-sdk@0.1.0-beta.6 \
 && npm cache clean --force
WORKDIR /app
