local Rules = {}
Rules.directions = {up={0,-1,180}, down={0,1,0}, left={-1,0,90}, right={1,0,-90}}

function Rules.begin(level)
    local game = {level=level, live={}, left=0, hearts=3, finished=false}
    for id, duck in ipairs(level.ducks) do
        game.live[id] = true
        if not duck.mascot then game.left = game.left + 1 end
    end
    return game
end

function Rules.free(game, id)
    local level = game.level
    local duck = level.ducks[id]
    if not duck or not game.live[id] or (duck.mascot and game.left > 0) then return false end
    local d = Rules.directions[duck.dir]
    for otherId, other in ipairs(level.ducks) do
        if game.live[otherId] then
            if d[1] == 0 and other.x == duck.x and (other.y-duck.y)*d[2] > 0 then return false end
            if d[2] == 0 and other.y == duck.y and (other.x-duck.x)*d[1] > 0 then return false end
        end
    end
    if level.gates then
        local lane = d[1] == 0 and duck.x or duck.y
        for _, open in ipairs(level.gates[duck.dir]) do
            if lane == open then return true end
        end
        return false
    end
    return true
end

function Rules.tap(game, id)
    if game.finished or game.hearts <= 0 or not game.live[id] then return "ignore" end
    if not Rules.free(game,id) then
        game.hearts = game.hearts - 1
        return game.hearts == 0 and "lost" or "blocked"
    end
    game.live[id] = nil
    if game.level.ducks[id].mascot then
        game.finished = true
        return "won"
    end
    game.left = game.left - 1
    return "exit"
end

function Rules.stars(game)
    return game.hearts == 3 and 3 or 2
end

return Rules
