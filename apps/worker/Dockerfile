FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY apps/worker/package.json apps/worker/

RUN npm ci --workspace=@basewalk/core --workspace=@basewalk/db --workspace=@basewalk/worker

COPY packages/core packages/core
COPY packages/db packages/db
COPY apps/worker apps/worker

USER node

CMD ["npm", "run", "start", "--workspace=@basewalk/worker"]
