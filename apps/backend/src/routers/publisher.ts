import {
  PublisherChangeResultSchema,
  PublisherCreateQuizSchema,
  PublisherGetQuizSchema,
  PublisherListQuizzesSchema,
  PublisherQuizDetailSchema,
  PublisherQuizPageSchema,
  PublisherSaveQuizSchema,
  PublisherHandoverSchema,
  PublisherLoginSchema,
  PublisherLogoutSchema,
  PublisherMembershipChangeSchema,
  PublisherMembersSchema,
  PublisherSessionSchema,
  PublisherWhoAmISchema,
  PublisherWorkspaceInputSchema,
} from '@arsnova/shared-types';
import { publicProcedure, publisherProcedure, publisherSessionProcedure, router } from '../trpc';
import { loginPublisher, logoutPublisher } from '../lib/publisherAuth';
import {
  changePublisherMembership,
  publisherIdentity,
  publisherMembers,
} from '../lib/publisherAccess';

import {
  createPublisherQuiz,
  getPublisherQuiz,
  listPublisherQuizzes,
  savePublisherQuiz,
} from '../lib/publisherQuiz';

export const publisherRouter = router({
  login: publicProcedure
    .input(PublisherLoginSchema)
    .output(PublisherSessionSchema)
    .mutation(({ input }) => loginPublisher(input.username, input.password)),
  logout: publisherSessionProcedure
    .output(PublisherLogoutSchema)
    .mutation(({ ctx }) => logoutPublisher(ctx.publisher)),
  whoami: publisherProcedure
    .output(PublisherWhoAmISchema)
    .query(({ ctx }) => publisherIdentity(ctx.publisher)),
  listQuizzes: publisherProcedure
    .input(PublisherListQuizzesSchema)
    .output(PublisherQuizPageSchema)
    .query(({ input, ctx }) => listPublisherQuizzes(ctx.publisher, input)),
  getQuiz: publisherProcedure
    .input(PublisherGetQuizSchema)
    .output(PublisherQuizDetailSchema)
    .query(({ input, ctx }) => getPublisherQuiz(ctx.publisher, input)),
  createQuiz: publisherProcedure
    .input(PublisherCreateQuizSchema)
    .output(PublisherQuizDetailSchema)
    .mutation(({ input, ctx }) => createPublisherQuiz(ctx.publisher, input)),
  saveQuiz: publisherProcedure
    .input(PublisherSaveQuizSchema)
    .output(PublisherQuizDetailSchema)
    .mutation(({ input, ctx }) => savePublisherQuiz(ctx.publisher, input)),
  members: publisherProcedure
    .input(PublisherWorkspaceInputSchema)
    .output(PublisherMembersSchema)
    .query(({ input, ctx }) => publisherMembers(ctx.publisher, input.workspaceId)),
  changeMembership: publisherProcedure
    .input(PublisherMembershipChangeSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => changePublisherMembership(ctx.publisher, input)),
  transferAdministration: publisherProcedure
    .input(PublisherHandoverSchema)
    .output(PublisherChangeResultSchema)
    .mutation(({ input, ctx }) => changePublisherMembership(ctx.publisher, input)),
});
