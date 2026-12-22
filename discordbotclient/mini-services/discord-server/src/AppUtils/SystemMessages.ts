/* Copyright Elysia © 2025. All rights reserved */

import { APIMessage, MessageType } from "discord-api-types/v10";
import Constants from "src/AppCore/Constants";

export async function GetSystemMessage () {
    return [
        // MessageData
        {
            id: "1000000000000000000",
            type: MessageType.Default as MessageType,
            channel_id: Constants.ChannelIdDefault,
            author: Constants.UserWelcome,
            attachments: [],
            content: "",
            embeds: [
                {
                    type: "rich",
                    description:
                        "TY for using my application, please join the discord: https://discord.gg/RQe55a2uhS",
                    color: 16750296,
                },
            ],
            mentions: [],
            mention_roles: [],
            pinned: false,
            mention_everyone: false,
            tts: false,
            timestamp: "2025-01-01T00:00:00.000Z",
            edited_timestamp: null,
            flags: 0,
            components: [],
        },
    ] as APIMessage[];
}
